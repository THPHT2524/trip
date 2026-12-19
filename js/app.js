/* app.js — 부팅과 화면 전환. 이 앱의 유일한 진입점이다.
   ─────────────────────────────────────────────────────────────────────────
   화면은 두 단계다. 앞선 두 프로젝트(card-dashboard·stock)는 한 단계짜리 탭 넷이었지만,
   여기는 **여행을 고른 뒤에야** 나머지가 뜻을 갖는다.

     /            여행 목록
     /t/<id>      일정   ← 여행 안의 첫 화면
     /t/<id>/map · /cost · /info

   ★그래도 진행 중이거나 곧 시작할 여행이 있으면 **목록을 건너뛰고 바로 연다.**
     현지에서 앱을 여는 이유가 그 여행이지 목록이 아니다.

   ★경로 라우팅이다(해시가 아니다). OAuth 가 돌아오는 `?code=` 자리와 겹치지 않는다.
     vercel.json 의 `/t/(.*)` → `/index.html` 리라이트가 새로고침을 견디게 해 준다. */
(function () {
  const $ = id => document.getElementById(id);
  const TABS = ['plan', 'map', 'cost', 'info'];
  const SEG = { plan: '', map: 'map', cost: 'cost', info: 'info' };

  let trips = [];          // 마지막으로 받은 여행 목록
  /* 카드에 그릴 '여행의 모양' — 여행당 한 줄과 공항 줄들(db.js 의 shape 참고).
     ★두 벌로 들고 있다: 받은 그대로(사본에 그대로 넣어야 한다)와 찾기 좋은 꼴. */
  let shape = { trips: [], air: [] };
  let sby = new Map();     // trip_id → 그 여행의 모양
  function setShape(raw) {
    /* ⚠ 옛 사본은 **줄 배열**이다(2026-09-17 이전에 받아 둔 것). 그 꼴이 오면 버린다 —
       다음에 제대로 받은 것이 덮어 준다. 안 버리면 카드가 없는 칸을 읽는다. */
    shape = (raw && !Array.isArray(raw) && Array.isArray(raw.trips))
      ? { trips: raw.trips, air: raw.air || [] } : { trips: [], air: [] };
    sby = new Map(shape.trips.map(x => [x.trip_id, x]));
  }
  /* 지금 보고 있는 목록이 로컬 사본인가, 그리고 **왜** 사본인가.
     null | 'offline'(연결이 없다) | 'fail'(연결은 있는데 못 받았다).
     ★참/거짓이 아니라 까닭을 든다(2026-09-28) — 띠가 '연결이 없어' 라고 적는데
       네트워크가 멀쩡한 실패에도 그 말이 나가면 화면이 거짓말을 한다. */
  let staleWhy = null;
  let homeErr = null;      // 목록을 못 받았다(사본도 없다). 있으면 판 대신 안내가 선다
  let tripId = null;       // 지금 열어 둔 여행
  let tab = 'plan';

  const DAYMS = 86400000;

  /* 문자열 이스케이프와 날짜·금액 서식은 util.js(U)에 있다 — plan.js 도 같은 것을 쓴다.
     이스케이프 규칙이 두 벌이 되면 한쪽만 고쳐지고, 그 한쪽으로 들어온 이름이 화면을 깨뜨린다. */
  const esc = U.esc;
  const fmtSpan = U.span;

  /* 진행 중 · 예정 · 지난 것. 날짜가 없는 여행은 '예정' 쪽에 둔다(아직 안 정한 것이지 지난 것이 아니다).
     ★목록을 **나누는 데는 안 쓴다**(2026-09-07부터 전부 연도별이다). 줄 하나가
       어떤 얼굴을 할지만 정한다: 진행 중이면 코발트 띠, 예정이면 D-n. */
  function phase(t) {
    const now = U.todayISO();
    if (t.start_on && t.end_on) {
      if (t.start_on <= now && now <= t.end_on) return 'now';
      return t.end_on < now ? 'past' : 'soon';
    }
    if (t.end_on) return t.end_on < now ? 'past' : 'soon';
    return 'soon';
  }

  // ── 라우팅 ────────────────────────────────────────────────────────────
  function readUrl() {
    const p = location.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (p[0] !== 't' || !p[1]) return { tripId: null, tab: 'plan' };
    const seg = p[2] || '';
    const found = TABS.find(k => SEG[k] === seg);
    return { tripId: p[1], tab: found || 'plan' };
  }

  /* ★★판마다 **마지막으로 보던 자리**를 적어 둔다(2026-09-07).
     전에는 판을 옮길 때 무조건 맨 위로 올렸다. 판을 갈아 끼우는 방식이라 스크롤이
     문서에 남는 것을 막으려던 것인데, 그게 '내 자리' 까지 같이 지웠다 —
     오사카·교토 일정은 문서가 10,070px 이라, 34번째 장소를 보다가 지도를 켰다
     돌아오면 2,600px 을 다시 굴려야 했다(실측). 홈도 마찬가지여서 스물다섯 번째
     여행에서 ← 를 누르면 2026년 맨 위로 돌아갔다.
   ★뒤로가기(popstate)는 **안 건드린다.** 브라우저가 이미 제 자리를 되돌려 주고 있어서
     (실측: 2,400px 그대로), 여기서 또 손대면 두 손이 같은 것을 잡는다. 자리를 적는
     것만 거기서도 하고, 되돌리는 것은 화면 안에서 옮길 때(push)만 한다. */
  const spot = new Map();
  const spotKey = (t, b) => (t || '') + '|' + b;

  function go(nextTripId, nextTab, push) {
    const wasInTrip = !!tripId;   // 여행에서 나오는 길인가 — 아래에서 모양을 다시 받는다
    spot.set(spotKey(tripId, tab), window.scrollY);   // 떠나기 전에 자리를 적는다
    tripId = nextTripId || null;
    tab = nextTab || 'plan';
    if (push) {
      const want = tripId ? ('/t/' + tripId + (SEG[tab] ? '/' + SEG[tab] : '')) : '/';
      if (location.pathname !== want) history.pushState(null, '', want);
    }
    render();
    /* ⚠ render() 뒤라야 한다 — 판이 hidden 이면 높이가 0 이라 scrollTo 가 잘린다.
       한 번도 안 가 본 판은 적어 둔 자리가 없으므로 0, 곧 예전과 같다. */
    if (push) window.scrollTo(0, spot.get(spotKey(tripId, tab)) || 0);
    /* 여행 안에서 바꾼 것이 홈의 지도·곧 수에 닿는다. 그리는 일은 안 막는다 —
       받아 온 뒤에 달라졌으면 그때 다시 그린다(refreshShape 주석 참고). */
    if (wasInTrip && !tripId) refreshShape();
  }

  // ── 그리기 ────────────────────────────────────────────────────────────
  /* ★★sticky 층의 높이를 **잰다.** 손으로 적은 64px 이 실제와 어긋난 것이 이번이
     두 번째다(2026-09-01 날짜 탭이 잘렸고, 2026-09-03 연도 머리띠 아래로 스크롤이
     비쳤다). 머리말 높이는 글꼴이 정하고 글꼴은 기기가 정한다 — 우리가 미리 알 수
     없는 값을 CSS 에 적어 두고 있었다. 실제로 지금도 **화면마다 다르다**:
     홈 64.19px · 여행 65px(뒤로 단추의 최소 높이 44px 때문). 상수는 하나였다.
   ★**내림한다.** 붙는 자리가 머리말 바닥보다 낮으면 그 틈으로 스크롤이 비쳐 보이고,
     높으면 머리말이 덮는다(z-index 가 더 크다). 어긋날 거면 덮는 쪽으로 어긋나야 한다.
   ★CSS 의 64px·44px 은 그대로 둔다 — 첫 페인트에는 잴 것이 아직 없다. */
  const shellSet = (name, el) => {
    if (!el) return;
    const h = Math.floor(el.getBoundingClientRect().height);
    if (h > 0) document.documentElement.style.setProperty(name, h + 'px');
  };
  function measureShell() {
    shellSet('--h-top', document.querySelector('.wrap:not([hidden]) .top'));
  }
  /* 글꼴이 늦게 와도(font-display: swap) 높이가 바뀐다 — 그때 다시 잰다. */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureShell);
  addEventListener('resize', measureShell);

  function render() {
    /* ★★목록에 **없는 여행은 열지 않는다**(2026-09-17). 못 불러왔거나 지워졌거나
       내보내진 여행이면 t 가 없는데, 그래도 판을 켜면 머리말만 '여행' 이라고 적힌
       빈 화면이 선다 — 게다가 '다시 시도' 단추는 목록 판 안에 있어서 그 상태에서는
       닿을 수가 없다. 목록으로 떨어뜨린다.
     ★tripId 는 **그대로 둔다.** 다시 받아 오면 그 여행이 목록에 들어오고 이 줄이
       저절로 참이 되어 돌아간다 — 주소를 고쳐서 링크를 버리지 않는다. */
    const t = trips.find(x => x.id === tripId);
    const inTrip = !!t;
    $('view-trips').hidden = inTrip;
    $('view-trip').hidden = !inTrip;
    $('tabs').hidden = !inTrip;
    document.body.dataset.view = inTrip ? 'trip' : 'trips';

    syncWatch();
    if (!inTrip) { renderTrips(); measureShell(); return; }

    /* ★머리말에는 국기를 안 단다. 작게 달면 윈도우에서 'JP' 두 글자로 떨어져
       글꼴이 깨진 것처럼 보인다 — 그래서 카드에서는 **크게 바탕에** 깔았다.
       그리고 여행 안에 들어와 있는 사람은 이미 어느 여행인지 안다(홈의 여권과
       카드 바탕이 그 일을 한다). 64px 머리말에 세 번째 표식을 넣지 않는다. */
    $('trip-name').textContent = t ? t.name : '여행';
    /* ★국가코드 뱃지는 이름 앞에 그대로 선다 — 홈 줄에서 누른 그 뱃지다.
       걷은 것은 **날짜 쪽자판**뿐이다(2026-09-06): 64px 한 줄에 판때기가 열 몇 장
       서니 분장처럼 보였다. 날짜는 판을 벗고 **글자색만** 이어받는다(--route).
     ★국기는 오른쪽 끝, 위아래 가운데. 이름 앞에 작게 달면 윈도우에서 'JP' 두 글자로
       떨어져 글꼴 깨진 것처럼 보이는데, 끝에 크게 두면 떨어져도 국가코드로 읽힌다. */
    /* ⚠ 머리말에서는 칸을 **나라 수만큼만** 건다. 홈에서 셋으로 고정한 것은 서른여덟
       줄이 세로로 맞아야 해서인데, 머리말은 한 줄뿐이라 맞출 상대가 없다. */
    const cc = t ? codeChars(t.country) : [];
    $('trip-cc').innerHTML = cc.length ? row([[0, cc, 'cc']], cc.length) : '';
    /* ★못 그리면 비운다 — 앞의 국가코드 뱃지가 같은 것을 이미 말했다(flagChars 참고) */
    $('trip-flag').textContent = (t && canDrawFlags()) ? U.flags(t.country).join(' ') : '';
    if (t) {
      const stops = (sby.get(t.id) || {}).stops || 0;
      const nd = U.tripDays(t);
      /* 2026.08.29 – 08.31 — 연도를 접지 않는다. 홈의 목록은 연도 띠가 이미
         말해 주지만 여행 하나만 열려 있는 여기에는 말해 줄 띠가 없다. */
      const a = t.start_on ? t.start_on.replace(/-/g, '.') : '';
      const dt = (t.start_on && t.end_on) ? `${a} – ${U.md(t.end_on)}` : (a || U.md(t.end_on));
      $('trip-span').className = 'span';
      $('trip-span').innerHTML =
        (dt ? `<span class="dt">${U.esc(dt)}</span>` : '')
        + (nd ? `<em>${nd}</em><b>days</b>` : '')
        + (stops ? `<em>${stops}</em><b>places</b>` : '');
    } else {
      $('trip-span').textContent = '';
      $('trip-flag').textContent = '';
    }
    /* ★tabindex 도 같이 옮긴다(2026-09-10). tablist 안에서는 **고른 하나만** 탭 순서에
       남고 나머지는 화살표로 간다 — 안 그러면 탭 키가 넷을 다 훑고서야 판에 닿는다. */
    document.querySelectorAll('#tabs button').forEach(b => {
      const on = b.dataset.tab === tab;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('.pane').forEach(p =>
      p.hidden = p.dataset.tab !== tab);

    /* 일정은 이 여행의 본체다 — 어느 탭으로 들어와도 먼저 받아 둔다.
       지도·비용은 **그 rows 를 넘겨받기만 한다** — 자기 것을 또 받지 않는다.
       (탭마다 따로 받으면 현지에서 탭 옮길 때마다 네트워크를 탄다.) */
    if (!t) return;
    Plan.open(t).then(() => {
      if (tab === 'map') Maps.open(t, Plan.rows());
      if (tab === 'cost') Cost.open(t, Plan.rows());
    });
    if (tab === 'info') Crew.open(t);
    measureShell();
  }

  function renderTrips() {
    const el = $('trips');
    /* 일정 탭이 쓰는 그 말과 같은 말이다(plan.js 의 drawDays) — 두 화면이 같은 일을
       같은 문장으로 알린다. */
    const STALE = {
      offline: '연결이 없어 마지막으로 받아 둔 목록을 보여줍니다',
      fail:    '목록을 못 받아 마지막으로 받아 둔 것을 보여줍니다',
      /* 목록은 멀쩡한데 **모양만** 못 받은 경우 — retryShape 이 두 번 묻고 포기한 자리다.
         이때 사라지는 건 세계지도·곳 수·쓴 돈이고, 목록과 날짜는 멀쩡하다. */
      shape:   '곳 수와 쓴 돈을 못 받았습니다 — 목록과 날짜는 그대로입니다',
    };
    const stale = staleWhy ? `<p class="note">${STALE[staleWhy] || STALE.fail}</p>` : '';
    /* ★★못 받았으면 **판을 세우지 않는다**(2026-09-17). 아래 빈 판은 '예정 없음' 이라고
       적는데, 그건 여행이 없다는 말이지 못 받았다는 말이 아니다 — 서른여덟 여행을
       가진 사람에게 그렇게 말하면 거짓말이다.
     ⚠ 여권도 같이 비운다. 목록이 없는데 '16개국 204일' 만 남아 있으면 불러온 것처럼
       보인다(passportHtml 은 trips 로 세므로 낡은 값이 그대로 남는다).
     ★말은 U.loadFail 이 짓는다 — 끊긴 것은 사람 말로 바꾸고 나갈 단추를 단다. */
    if (homeErr) {
      $('passport').innerHTML = '';
      el.innerHTML = U.loadFail('여행을 못 불러왔습니다', homeErr, Outbox.isOffline(homeErr));
      return;
    }
    /* ★★여행이 없어도 **판은 켜져 있다**(2026-09-06). 전에는 판이 통째로 사라지고
       가운데에 회색 두 줄만 남았는데, 그건 이 화면이 무엇인지 잊은 모습이다 —
       공항 안내판은 뜰 편이 없어도 꺼지지 않는다. 머리와 칸 이름을 그대로 세우고
       한 줄을 **빈 쪽자로** 남긴 뒤, 이름 자리에만 '예정 없음' 을 태운다.
       ★안내는 판의 목소리(mono)로 판 밑에 붙인다. 동작 이름은 단추에 적힌 그대로
         쓴다 — '＋ 새 여행' 을 눌러야 하는데 '여행 추가' 라고 적으면 못 찾는다. */
    if (!trips.length) {
      el.innerHTML = stale + '<div class="tboard">'
        + '<div class="tbtop"><span class="pl" aria-hidden="true">✈</span>'
        + '<b>TRIPLIST</b><em>DEPARTURES</em>'
        + `<span class="cnt">${cells(0, 2)}<em>times</em></span></div>`
        + '<div class="tbhd" aria-hidden="true"><span>Date</span><span>To</span></div>'
        + '<div class="trip is-none" aria-hidden="true">'
        +   `<span class="ttop"><span class="tg">${row([], DATE_COLS)}</span>`
        +   `<span class="tg tcc">${row([], CC_COLS)}</span></span>`
        +   `<span class="tnm"><span class="tg tfl">${row([], FLAG_COLS)}</span>`
        +   `<span class="tg">${row([[0, '예정 없음', 'nm']], NAME_COLS)}</span></span>`
        + '</div></div>'
        /* ⚠ '없다' 를 두 번 말하지 않는다 — 판이 이미 '예정 없음' 을 띄웠다.
           여기 남는 것은 **무엇을 하면 되는지**뿐이다. */
        + '<p class="boardsay"><b>＋ 새 여행</b> 으로 첫 줄을 올리세요.<br>'
        + '받은 <b>초대 코드</b>로도 들어올 수 있습니다.</p>';
      return;
    }
    $('passport').innerHTML = passportHtml();
    fitFlags();
    /* 전에 적은 도시를 제안한다 — 같은 도시를 다른 철자로 적어 두 곳으로 세지 않게 */
    const seen = new Set();
    trips.forEach(t => U.cityList(t.cities).forEach(c => seen.add(c)));
    $('citylist').innerHTML = [...seen].sort()
      .map(c => `<option value="${esc(c)}"></option>`).join('');

    /* ★★여행을 **해마다** 나눈다. 서른여덟이 한 덩어리로 서 있으면 '작년에 어디
       갔더라' 를 찾을 방법이 없다 — 연도가 이 목록의 자연스러운 눈금이다.
       ★나뉘고 나면 카드에서 연도를 뺄 수 있다(머리띠가 이미 말한다) — 같은 말을
         서른여덟 번 되풀이하지 않는다.
     ★★'지금' · '예정' 띠를 걷었다(2026-09-07). 앞으로의 것도 **연도 안에** 넣는다.
       띠 둘이 한 해를 세 조각으로 갈라 놓고 있었는데, 그 셋 중 둘은 대개 한 줄짜리라
       머리띠가 줄보다 큰 꼴이었다 — 게다가 오늘 떠난 여행과 나흘 뒤 떠날 여행이
       같은 2026년인데 서로 다른 구역에 서서, 연도 띠의 '4 TIMES 24 DAYS' 가
       그 둘을 안 세는 수가 됐다.
     ★그 자리를 대신하는 것은 **줄 자신**이다: 진행 중인 여행 한 줄만 코발트 띠를
       두르고 바탕이 밝다(.is-now). 나머지는 상태 조각(D-4)이 말한다 —
       구역을 나누지 않아도 눈이 먼저 그 줄에 앉는다. */
    const byYear = new Map();
    trips.forEach(t => {
      const y = (t.end_on || t.start_on || '').slice(0, 4) || '언젠가';
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(t);
    });
    let html = '';
    [...byYear.keys()].sort().reverse().forEach(y => {
      html += section(y, byYear.get(y), y !== '언젠가');
    });
    /* ★판은 **하나**다. 해마다 상자를 따로 두면 안내판 여러 개가 쌓인 것처럼 보인다 —
       연도 띠는 그 한 판 안의 구역 머리다.
     ★칸 이름도 맨 위에 한 번만. 연도 띠가 sticky 라 그 밑에 또 두면 스크롤할 때마다
       되풀이된다. 영문만 쓴다 — 아래 값만 보면 무슨 칸인지 알고, 한글을 얹으면 두 줄이 된다.
     ⚠ .tboard 에 overflow:hidden 을 걸지 말 것. 스크롤 상자가 되어 연도 띠의
       position:sticky 가 화면이 아니라 이 상자에 붙는다(= 안 붙는다). */
    /* ★★판이 제가 무슨 판인지 **선언한다**(2026-09-04). 칸 이름만 있으면 표로 시작하는데,
       안내판은 늘 머리에 이름과 시계를 단다. 위 여권 카드가 TRIPLOG · PASSPORT 라
       둘이 **여권과 출발 안내판 한 쌍**이 된다.
     ★오른쪽 끝은 시계 자리인데, 이 판에는 **몇 번 다녀왔는지**를 놓는다. 시계는 폰이
       이미 위에 달고 있고, 이 목록에서 궁금한 것은 시각이 아니라 여행 수다.
     ★그 수도 쪽자에 앉는다 — 판 위에서 숫자는 다 그렇게 선다. */
    el.innerHTML = stale + '<div class="tboard">'
                 + '<div class="tbtop"><span class="pl" aria-hidden="true">✈</span>'
                 + '<b>TRIPLIST</b><em>DEPARTURES</em>'
                 + `<span class="cnt">${cells(trips.length)}<em>times</em></span></div>`
                 /* ★days·places 는 **숫자 바로 옆**에 붙인다(2026-09-04). 머리줄로 올렸더니
                    스물두 칸 건너에 있어서 무슨 수인지 눈으로 이어야 했다 — 붙어 있어야 읽힌다.
                  ★그래서 머리줄에는 **Date · To 만** 남는다. 'Trip' 을 오른쪽 끝에 뒀었는데
                    거기 선 것은 여행 이름이 아니라 PLACES 였다(321~346px, 실측) — 머리줄이
                    가리키는 곳에 그 물건이 없으면 머리줄이 거짓말을 한다. 이름은 아랫줄을
                    통째로 쓰므로 그 위에 붙일 칸 이름이 애초에 없다. */
                 + '<div class="tbhd" aria-hidden="true">'
                 + '<span>Date</span><span>To</span></div>'
                 + html + '</div>';
  }

  /* ★★쪽자 넘어가기(스플릿 플랩)를 **네 번 만들어 네 번 다 걷었다.**
     ① ~ ③ (2026-09-04) 은 값이 너무 컸다:
       · content: attr(data-c) 를 칸마다 다섯 번씩 갈아 끼우니 그때마다 그 칸의
         레이아웃이 다시 계산됐다. 빠르게 훑으면 한 번에 수백 칸이 그 짓을 한다.
       · 스크롤 한 번에 getBoundingClientRect() 를 서른여덟 번 돌았다.
       · 한꺼번에 열 줄이 켜지면 마지막 줄은 756ms 뒤에나 시작해서, 그 전에 1.2초
         안전줄이 먼저 걸려 애니메이션 없이 툭 나타났다.
     ④ (2026-09-07) 은 그 셋을 다 고쳤다 — 칸에 아무것도 안 쓰고(transform 하나),
       자리는 그릴 때 한 번만 재고, 물결을 열 칸에서 끊어 어느 줄이든 351ms 에
       끝났다. 실측으로 줄 하나 3.4ms, 한 판정에 여덟 줄로 제한, 타임라인이 멈춰도
       700ms 뒤 판이 제대로 서는 것까지 확인했다. **그런데도 폰에서 보니 별로였다.**
     ★★그러니 이건 값의 문제가 아니다. 값을 다 맞춰도 안 예쁜 것이라, 다시 만들
       이유가 없다. 판은 바로 서는 것이 낫다. */
 /* 머리띠 하나와 그 아래 카드들. 머리띠는 **그 묶음이 얼마였는지**까지 말한다 —
     연도만 적으면 눈금일 뿐이지만, 옆에 '7 times 41 days' 가 붙으면 그 해의 크기가 읽힌다. */
  /* ★한 해를 **한 상자**로 묶는다. 머리띠가 sticky 인데 상자가 없으면 형제끼리
     같은 자리(top: --h-top)에 겹쳐 붙는다 — 2026 과 2025 가 한 줄에 포개졌다
     (2026-09-03). 상자가 있으면 제 구간이 지나갈 때 다음 해가 밀어낸다. */
  /* ⚠ ph 를 안 받는다 — 줄마다 제 날짜로 phase 를 다시 잰다(구역이 없어졌으므로).
     같은 해 안에 진행 중인 것과 지난 것이 섞여 서기 때문이다. */
  function section(title, list, bare) {
    const days = list.reduce((a, t) => a + U.tripDays(t), 0);
    /* ★그 해가 얼마였는지도 **쪽자로 센다**(2026-09-04). '여행 4 · 24일' 은 글이었고,
       판 위에서 혼자 글이면 거기만 딴 물건으로 보인다. 수는 칸에, 이름은 옆에 작게 —
       판 머리의 '38 times' 와 같은 어법이다. 자리는 둘 다 두 자리.
     ⚠ 한 해에 100일 넘게 다니면 두 칸에 안 들어간다 — 판은 늘어나지 않으므로 잘린다. */
    const gn = row([['r', list.length, '']], 2) + '<em>times</em>'
             + (days ? row([['r', days, '']], 2) + '<em>days</em>' : '');
    return `<section class="ygroup">`
         + `<h2 class="grouphd${bare ? ' year' : ''}">`
         + `<span class="gt">${bare ? cells(title) : esc(title)}</span>`
         + `<span class="gn">${gn}</span></h2>`
         + list.map(t => card(t, phase(t))).join('')
         + `</section>`;
  }

  /* 여권의 머리 — 이름 한 줄, 종류 한 줄, 그리고 오른쪽에 지나온 것의 띠.
     ★진짜 여권의 인적사항면이 그렇게 생겼다: 발급기관 이름과 문서 종류가 위에,
       사진(또는 표식)이 옆에. 아래 격자·MRZ 와 합쳐 한 장이 된다.
   ★★오른쪽의 앱 표식(세로 레일에 점 둘)을 **가로로 눕히고 일정으로 채웠다**
     (2026-09-04). 표식은 앱 아이콘을 되풀이할 뿐 아무것도 말하지 않았는데, 그 자리는
     여권에서 유일하게 비어 있던 자리였다. 이제 **다녀온 것이 무엇으로 이뤄졌는지**를
     말한다 — 카드의 미니 레일과 같은 어법이라 배울 것이 없다.
   ★점은 **구분마다 하나씩, 여섯 개 전부**다. 수만큼 길이를 주는 막대로 먼저 그려
     봤는데(2026-09-04), 그건 이 카드가 이미 하는 일이 아니다 — 무엇을 얼마나 했는지는
     비용 탭의 '무엇에' 가 센다. 여기 있어야 하는 것은 **이 앱이 색으로 무엇을 말하는지**,
     곧 범례다. 그래서 없었던 구분도 뺀 자리 없이 선다.
   ★레일은 양끝으로 삐져나온다 — 여행이 이 카드에서 끝나지 않는다는 뜻이고,
     카드의 미니 레일도 그렇게 생겼다. */
  function pheadHtml() {
    const dots = U.KINDS.map(k =>
      `<i style="--k:var(--${U.kvar(k)})"></i>`).join('');
    const label = U.KINDS.join(', ');
    return `<div class="phead">
    <div class="pname">
      <b>TRIPLOG</b>
      <span class="ptype" aria-hidden="true"><svg viewBox="0 0 14 12" class="pico">
        <rect x=".8" y=".8" width="12.4" height="10.4" rx="2.2"/>
        <circle cx="4.9" cy="6" r="1.7" class="f"/>
        <path d="M8.6 4.5h2.6M8.6 7.5h2.6"/></svg> <i>·</i> PASSPORT</span>
    </div>
    <div class="prail" role="img" aria-label="일정 구분 ${esc(label)}">${dots}</div>
  </div>`;
  }

  /* ── 여권 위의 세계지도 ──────────────────────────────────────────────────
     **다녀온 공항을 점으로 찍는다.** 여권 격자가 '얼마나' 를 말한다면 지도는 '어디를'
     말한다 — 같은 사실을 두 번 적는 것이 아니라 서로 다른 것을 센다.
     ★항로 선은 안 긋는다. 일정에 적는 해외 공항은 **도착·출발 두 점**뿐이라 인천 쪽이
       없다. 있는 점끼리 이으면 타지도 않은 노선이 그려진다 — 모르는 것을 그리지 않는다.
     ★공항은 **이름으로** 가려낸다(끝이 '공항'). '간사이공항점' 같은 가게가 딸려 오므로
       포함이 아니라 **끝나는지**를 본다(2026-09-03에 식당 셋이 딸려 왔다).
     ★같은 공항을 여러 번 갔어도 점은 하나다. 몇 번 갔는지는 여권 격자와 카드가 말한다. */
  /* 집. 모든 여행이 여기서 시작하고 여기로 돌아온다.
     ★**일정 줄로 넣지 않는다.** 넣으면 지도 탭이 그날 화면을 인천까지 잡느라 확 넓어지고,
       안 지나간 줄이 하나 늘고, 여권의 '장소' 수도 같이 오른다 — 그림 때문에 기록을
       바꾸는 것은 거꾸로다. 여기서는 **화면에만 쓰는 상수**로 둔다.
     ★인천이 아니라 '서울' 이다. 제주는 김포에서 갔고 둘은 지도에서 1픽셀 안쪽이다. */
  const HOME = { lat: 37.50, lng: 126.60 };
  /* 연속한 두 공항이 이만큼 안에 붙어 있으면 **비행기로 건넜다**고 본다.
     ★날짜 순서만으로 이으면 안 탄 노선이 생긴다: 포르투→리스본은 143시간(육로),
       LA→라스베가스는 151시간(차)이다. 실제 항공편은 바르셀로나→포르투 1.0시간,
       라스베가스→샌프란시스코 1.7시간, 리스본→도하 8.9시간, 두바이→말레 9.8시간 —
       열두 시간이면 둘이 깨끗하게 갈린다(2026-09-03에 전 여행을 훑어 확인). */
  const FLIGHT_H = 12;

  /* 그을 항로. 여행마다 **서울→첫 공항**, 여행 안의 실제 항공편, **마지막 공항→서울**. */
  function legsOf(air) {
    const byTrip = new Map();
    air.forEach(r => {
      if (!byTrip.has(r.trip_id)) byTrip.set(r.trip_id, []);
      byTrip.get(r.trip_id).push(r);
    });
    const key = p => p.x.toFixed(1) + ',' + p.y.toFixed(1);
    /* ★선은 **중복을 걷고**(서울–제주가 열세 번이다), 세는 것은 **안 걷는다**
       — 그림은 길을 보여 주고 숫자는 횟수를 말한다. 둘은 다른 물음이다. */
    const out = new Map();
    let flown = 0;
    const add = (a, b) => {
      const pa = WORLD.at(a.lat, a.lng), pb = WORLD.at(b.lat, b.lng);
      if (!pa || !pb || key(pa) === key(pb)) return;
      flown += 1;
      const k = [key(pa), key(pb)].sort().join('|');
      if (!out.has(k)) out.set(k, [a, b]);
    };
    const stamp = r => Date.parse(r.on_date + 'T' + (r.at_time || '00:00:00') + 'Z');
    byTrip.forEach(rows => {
      rows.sort((x, y) => stamp(x) - stamp(y));
      add(HOME, rows[0]);
      add(rows[rows.length - 1], HOME);
      for (let i = 1; i < rows.length; i += 1) {
        if (stamp(rows[i]) - stamp(rows[i - 1]) <= FLIGHT_H * 36e5) add(rows[i - 1], rows[i]);
      }
    });
    return { lines: [...out.values()], flown };
  }

  function worldHtml(air, legs) {
    /* 같은 공항을 **몇 번** 지났는지까지 센다 — 점 크기가 그 수다.
       ★이름과 지난 여행도 같이 담는다(2026-12-03) — 점을 누르면 열리는 시트가
         이걸로 채워진다. 세는 일과 같은 순회라 따로 돌 것이 없다. */
    const seen = new Map();
    air.forEach(r => {
      if (!/공항$/.test(String(r.name || ''))) return;
      const p = WORLD.at(r.lat, r.lng);      // 좌표가 없거나 이상하면 null 을 준다
      if (!p) return;
      const k = p.x.toFixed(1) + ',' + p.y.toFixed(1);
      let hit = seen.get(k);
      if (!hit) { hit = { x: p.x, y: p.y, n: 0, name: String(r.name), trips: new Set() }; seen.set(k, hit); }
      hit.n += 1;
      hit.trips.add(r.trip_id);
    });
    if (seen.size < 2) return '';            // 점 하나짜리 지도는 지도가 아니다

    /* 항로를 **점 아래에** 깐다 — 위에 그으면 선이 점을 가로지른다. */
    const arcs = legs.lines.map(([a, b]) => WORLD.arc(a, b)).filter(Boolean)
      .map(d => `<path d="${d}"/>`).join('');

    /* ★★점을 다 같은 크기로 찍었더니 밋밋했다. 실제로는 제주 26번·홍콩 6번·포르투 1번
       으로 **크게 다른데** 그걸 안 보여 주고 있었다. 넓이가 아니라 **지름을 제곱근**으로
       키운다 — 넓이로 키우면 제주 하나가 동해를 덮는다.
       ★위계가 생기면서 화면도 산다: 자주 지난 문이 크고, 한 번뿐인 곳은 작다. */
    /* ★선을 그은 뒤로 점을 줄였다. 항로가 서울 한 점에 모이는데 점이 크면 선의
       끝이 점 안으로 파묻혀 어디서 어디로 가는지가 안 읽힌다 — 점은 자리를,
       선은 흐름을 맡는다. */
    const rOf = n => 3.5 + Math.min(4, Math.sqrt(n - 1) * 1.7);
    const pts = [...seen.values()];
    const c = (p, r) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}"/>`;
    /* 후광을 **먼저** 다 깔고 점을 얹는다 — 섞어 그리면 옆 점의 후광이 앞 점을 덮는다.
       ★★반짝임은 **박자도 저마다 다르게**. 시작점만 흩고 주기를 5초로 통일했더니
         스물여섯이 같은 속도로 흐르는 물결이 되어 **반짝이는 것으로 안 보였다**
         (2026-09-04). 별은 저마다 제 속도로 깜빡인다 — 주기를 2.6~5.8초로 흩는다.
       ★자리에서 뽑는다. 그래서 다시 그려도 같은 박자고, 새로 고칠 때마다 튀지 않는다.
         좌표를 섞은 값이라 규칙이 눈에 안 잡힌다(순번으로 뽑으면 줄줄이 늘어선다).
       ★움직임을 줄여 달라는 설정이면 css 의 전역 규칙이 통째로 끈다. */
    const glow = pts.map((p) => {
      const seed = p.x * 7.13 + p.y * 3.71;
      const dur = 5.6 + (seed % 5.4);          // 5.6~11초 — 2.6~5.8초는 너무 빨랐다
      const delay = seed % dur;
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(rOf(p.n) * 2).toFixed(1)}"`
        + ` style="animation-duration:${dur.toFixed(2)}s;animation-delay:-${delay.toFixed(2)}s"/>`;
    }).join('');
    const dots = pts.map(p => c(p, rOf(p.n))).join('');
    /* 집은 **속이 빈 점**. 다녀온 곳이 아니라 떠나온 곳이라 다르게 그린다. */
    const home = WORLD.at(HOME.lat, HOME.lng);
    wspots = clump(pts);
    /* 지도를 **단추로 감싼다**. 생김새는 그대로고(css .wmapb 가 단추 꼴을 다 걷는다)
       읽어 주는 쪽에서는 그림이 아니라 누를 것이 된다 — 그래서 label 을 단추로
       올리고 svg 는 숨긴다. 같은 설명을 두 번 읽히지 않는다. */
    return `<button type="button" class="wmapb"`
         + ` aria-label="다녀온 공항 ${seen.size}곳 — 눌러서 어디인지 보기">`
         + `<svg class="wmap" viewBox="${WORLD.vb}" aria-hidden="true">`
         + `<path class="wland" d="${WORLD.d}"/>`
         + `<g class="wleg">${arcs}</g>`
         + `<g class="wglow">${glow}</g><g class="wdot">${dots}</g>`
         + `<circle class="whome" cx="${home.x.toFixed(1)}" cy="${home.y.toFixed(1)}" r="4.5"/>`
         + `</svg></button>`;
  }

  /* ── 세계지도에서 누를 수 있는 자리 ──────────────────────────────────────
     ★★**점 하나씩은 못 누른다**(2026-12-03 실측, 375px). 지도는 341×148px 로 그려지고
       점 지름은 2.4~5.1px, 가장 가까운 두 점 사이는 **0.34px** 다 — 사실상 한 점이다.
       공항 27곳이 화면 8px 안에서 **14덩어리**로 뭉친다: 제주·대구·포항경주·나하·
       상하이 푸둥이 한 자리고, 홍콩·타오위안·마카오, 하네다·나리타·간사이,
       두바이·도하, 치앙마이·수완나품, 포르투·리스본, LA·라스베이거스·샌프란시스코가
       각각 한 자리다. 44px 터치 영역을 점마다 줄 자리가 없다.
     ★지도를 키워 떼어 놓는 길은 없다 — 0.34px 을 8px 로 벌리려면 23배다.
     ★그래서 **점이 아니라 자리를 집는다.** 지도 아무 데나 누르면 가장 가까운 덩어리를
       열고, 거기 겹친 공항을 한 장에 다 적는다. 손가락이 겨누는 것이 점이 아니라
       그 점이 차지한 칸이 되므로, 14덩어리면 넉넉하다.
     ★묶는 자는 화면 8px(=SVG 24). 터치 기준인 44px 로 묶으면 일본이 통째로 한 덩어리가
       된다 — 묶는 것은 '한 점으로 보이는가' 고, 누르는 넉넉함은 최근접이 따로 맡는다. */
  const CLUMP = 24;
  let wspots = [];
  function clump(pts) {
    /* 많이 지난 점부터 집어 **그 점이 덩어리의 자리**가 되게 한다. 순서를 안 정하면
       같은 덩어리가 그릴 때마다 다른 점을 대표로 세운다. */
    const out = [];
    [...pts].sort((x, y) => y.n - x.n).forEach(p => {
      const near = out.find(s => Math.hypot(s.x - p.x, s.y - p.y) <= CLUMP);
      if (near) near.ports.push(p);
      else out.push({ x: p.x, y: p.y, ports: [p] });
    });
    return out;
  }

  /* ── 여권 ────────────────────────────────────────────────────────────────
     **지나온 것의 총량.** 목록 위에 한 줄로 선다.
     ★여기 세는 것은 전부 이미 갖고 있는 사실이다 — 지어내지 않는다:
       나라와 도시는 **여행에 적어 둔 대로**, 장소는 좌표로 중복을 걷은 수,
       일은 여행 기간의 합, 쓴 돈은 원화로 모은 합.
     ★여행이 하나도 없으면 아무 말도 안 한다. 0개국 0곳은 알려 줄 것이 없다. */
  /* 여권 아래 기계판독구역(MRZ). 진짜 여권처럼 44칸 두 줄에 `<` 로 채운다.
     ★장식이 아니라 **같은 사실을 다른 문법으로 한 번 더** 적은 것이다 — 위 격자가
       사람용이면 이건 도장 자국이다. 지어낸 값은 한 칸도 없다. */
  const MRZ = 44;
  const pad = (t) => (t + '<'.repeat(MRZ)).slice(0, MRZ);
  const mrzSafe = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]+/g, '<');
  /* ★격자 라벨과 **같은 열쇠**를 쓴다 — 라벨을 바꾸면 여기도 바꿔야 도장이 찍힌다. */
  const MRZ_CODE = { COUNTRIES: 'C', CITIES: 'T', FLIGHTS: 'F', DAYS: 'D' };
  /* ★위 격자에 **선 칸만** 적는다. 전에는 0 도 그대로 찍어서, 셈을 못 받아 온 날
     '1C<0A<0P<3D' 라고 도장이 찍혔다 — 없는 것을 0 이라고 말한 셈이다(2026-09-02 폰). */
  function mrzLines(cells) {
    const who = mrzSafe((DB.email() || '').split('@')[0]) || 'TRAVELLER';
    return [pad('P<KOR<' + who),
            pad(cells.filter(([k]) => MRZ_CODE[k]).map(([k, v]) => v + MRZ_CODE[k]).join('<'))];
  }

  /* 국기 줄을 **판에 맞춘다.** 몇 장인지에 따라 겹치는 폭도 줄 수도 달라지므로 그려진 뒤에 잰다.
     ★반 넘게 가리지 않는다 — 그 이상 겹치면 국기가 색 띠가 되어 무엇인지 알 수 없다.
       그래도 안 들어가면 줄을 하나 더 준다(세 줄까지). 거기서도 넘치면 끝을 흐린다. */
  /* ★국기 이모지가 **그림으로 그려지는가.** 윈도우는 안 그리고 'JP' 두 글자로 떨어뜨린다.
     ★폭으로는 못 가른다 — 대체 글자가 본문보다 **작게** 그려져서, 진짜 국기보다
       좁게 나오는 일이 있다(2026-09-02 측정: 국기 19.8 vs 'JP' 24.2 — 판정이 뒤집혔다).
     ★**색으로 가른다.** 검은색으로 찍어 보고 색이 남아 있으면 그림이고, 회색조뿐이면
       글자다. 일장기는 빨간 동그라미가 있어 이 판별에 쓸 수 있다. */
  let drawsFlags = null;
  function canDrawFlags() {
    if (drawsFlags !== null) return drawsFlags;
    drawsFlags = false;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 28;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#fff'; x.fillRect(0, 0, 28, 28);
      x.fillStyle = '#000'; x.textBaseline = 'top';
      x.font = '22px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      x.fillText('🇯🇵', 0, 0);
      const d = x.getImageData(0, 0, 28, 28).data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) > 30) { drawsFlags = true; break; }
      }
    } catch (e) { /* 캔버스를 못 쓰면 안전한 쪽(글자)으로 */ }
    return drawsFlags;
  }

  /* 한 줄을 재서 겹침을 정한다. **겹치고도 남은 넘침(px)** 을 돌려준다 —
     부르는 쪽이 그 값으로 줄을 하나 더 쓸지 정한다. */
  function fitRow(box) {
    const n = box.children.length;
    /* ★글자로 떨어지는 곳에서는 **겹치지 않는다.** 국기를 반씩 겹치면 부채처럼 보이지만
       'JP' 를 반씩 겹치면 글자 뭉치가 된다 — 같은 규칙이 두 곳에서 반대로 작동한다. */
    box.classList.toggle('ascii', !canDrawFlags());
    box.style.setProperty('--lap', '0px');      // 재기 전에 겹침을 푼다
    if (n < 2) return 0;
    /* ★한 장 폭 × 장수로 셈하면 안 된다 — 국기마다 폭이 다르다(윈도우에서 두 글자로
       떨어질 때는 더 다르다: JP 19.8 · MO 24…). 실제로 넘친 만큼을 scrollWidth 로 잰다. */
    const cs = getComputedStyle(box);
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const content = box.scrollWidth - padX;
    const over = content - (box.clientWidth - padX);
    if (drawsFlags) {
      /* ★★겹침을 '얼마나 가리나' 가 아니라 **'얼마나 보이나'** 로 센다.
         겹침이 두 군데서 왔기 때문이다: `--lap` 말고도 `.pflags b` 의 음수 여백이
         이모지 제 여백을 걷는다며 양옆을 당기고 있다. 둘을 따로 두니 5분의 1로
         적어 놓고 화면에서는 5분의 2가 겹쳤다(2026-09-03 아이폰).
         ★★그리고 **국기 한 장의 진짜 폭을 잰다.** 애플 이모지 폭을 1.16em 으로
           어림해서 셈했더니 화면과 안 맞았다 — 이모지 폭은 글꼴마다 다르고 우리가
           그것을 알 방법이 없다. 그러니 b 의 여백을 잠깐 걷고(.bare) 한 번 재서
           **맨 글리프 폭**을 얻는다. 재는 값이 둘이라 레이아웃을 두 번 훑지만
           국기 열댓 장짜리 줄이라 부담이 없고, 대신 어림한 상수가 하나도 안 남는다.
         ★넘쳐도 더 겹치지 않는다. 대신 fitFlags 가 줄을 하나 더 쓴다 —
           뭉개진 한 줄보다 두 줄이 낫다. */
      const SHOW = 0.75;                          // 한 장이 4분의 3은 보인다
      box.classList.add('bare');
      const bare = box.scrollWidth - padX;        // 국기끼리 안 당겼을 때
      box.classList.remove('bare');
      box.style.setProperty('--lap',
        Math.max(0, (content - bare * SHOW) / n).toFixed(2) + 'px');
    }
    return box.scrollWidth - box.clientWidth;   // 겹치고도 남은 것
  }

  /* ★★줄 수는 **재서 정한다.** 여행이 서른여덟이 되자 국기가 43장이 됐고, 한 줄로는
     겹침이 상한(반)에 걸려 오른쪽이 잘려 나갔다(2026-09-03). 겹치고도 넘치면 줄을
     하나 더 준다 — 국기를 버리는 것보다 줄을 늘리는 편이 낫다.
     ★넘칠 때만 늘린다. 국기 셋을 두 줄로 가르면 여백만 늘고 읽히는 것은 없다.
     ★세 줄에서 멈춘다. 그보다 길어지면 국기 띠가 여권을 잡아먹는다 — 그때는 끝을
       흐려서 '잘린 것' 이 아니라 '더 있다' 로 읽히게 둔다. */
  function fitFlags() {
    const wrap = $('passport').querySelector('.pflagwrap');
    if (!wrap) return;
    /* 다시 잴 때는 낱장을 모두 걷어 낸다 — 나눠 둔 채로는 '한 줄에 들어가나' 를
       물을 수 없다(창을 넓히면 다시 한 줄로 돌아와야 한다). */
    const all = [];
    [...wrap.children].forEach(r => { all.push(...r.children); r.remove(); });
    if (!all.length) return;
    for (let k = 1; k <= 3; k++) {
      wrap.textContent = '';
      const per = Math.ceil(all.length / k);
      const rows = [];
      for (let i = 0; i < all.length; i += per) {
        const row = document.createElement('div');
        row.className = 'pflags';
        all.slice(i, i + per).forEach(el => row.append(el));
        wrap.append(row);
        rows.push(row);
      }
      const left = rows.map(fitRow);
      if (k === 3 || left.every(o => o <= 1)) {
        rows.forEach((r, i) => r.classList.toggle('cut', left[i] > 1));
        return;
      }
    }
  }
  addEventListener('resize', fitFlags);

  /* 집을 수 있는 거리. SVG 120 = 375px 화면에서 41px 쯤이다.
     ★상한을 안 두면 남태평양 한가운데를 눌러도 제주가 열린다 — 그건 지도가 아니라
       복권이다. 넉넉하되 '그 근처를 겨눴다' 가 사실이어야 한다. */
  const REACH = 120;
  function nearSpot(svg, ev) {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    const q = pt.matrixTransform(m.inverse());
    let best = null, bd = REACH;
    wspots.forEach(s => {
      const d = Math.hypot(s.x - q.x, s.y - q.y);
      if (d <= bd) { bd = d; best = s; }
    });
    return best;
  }

  /* 한 자리에 겹친 공항들과, 그 문을 지난 여행들.
     ★★**주어는 공항이다.** 나라와 도시는 여행의 값이지 공항의 값이 아니라서, 그대로
       점에 붙이면 '도하공항 — 몰디브' 가 된다(갈아타느라 공항에만 있었던 여행이다).
       그래서 공항 이름을 머리로 세우고 나라·도시·일자는 **여행 줄**에 붙인다 —
       '공항은 지나온 문이지 다녀온 곳이 아니다'(passportHtml 주석과 같은 규칙).
     ★여행은 trips 순서를 그대로 쓴다 — 이미 최신순이라 따로 정렬할 것이 없다. */
  function wsheetHtml(spots) {
    const nationsOf = t => U.codeList(t.country).map(c => U.countryName(c)).filter(Boolean);
    const when = t => (t.start_on
      ? t.start_on.replace(/-/g, '.') + (t.end_on ? ' – ' + U.md(t.end_on) : '')
      : (t.end_on ? U.md(t.end_on) : ''));
    return spots.flatMap(s => s.ports).map(p => {
      const rows = trips.filter(t => p.trips.has(t.id));
      /* ★나라가 하나뿐이면 **공항 머리로 올린다**. 제주 아래 '한국' 이 열세 번 서는
         것은 사실이지만 읽을 것이 못 된다 — 공항이 안 움직이니 나라도 안 움직인다.
         ★섞일 때만 줄마다 적는다: 도하 하마드공항은 몰디브 가는 길에도, 아랍에미리트
           가는 길에도 지난다. 그때가 이 칸이 실제로 일하는 때다. */
      const nat = [...new Set(rows.flatMap(nationsOf))];
      const one = nat.length === 1 ? nat[0] : '';
      return `<section class="wport">
        <h3>${esc(p.name)}${p.n > 1 ? `<span class="wn">${p.n}번</span>` : ''}${
          one ? `<span class="wc">${esc(one)}</span>` : ''}</h3>
        ${rows.map(t => {
          const title = U.tripName(t.name, t.cities);
          /* 여행 이름이 이미 말한 것은 안 적는다 — '제주 / 한국 · 제주' 는 한 줄 안에
             같은 말이 두 번이다. 머리로 올린 나라도 뺀다. */
          const sub = [...new Set([...nationsOf(t), ...U.cityList(t.cities)])]
            .filter(x => x !== one && !title.includes(x)).join(' · ');
          return `<div class="wtrip"><b>${esc(title)}</b><time>${esc(when(t))}</time>`
            + (sub ? `<i>${esc(sub)}</i>` : '') + '</div>';
        }).join('')}
      </section>`;
    }).join('');
  }

  function openWorld(spots) {
    const ports = spots.flatMap(s => s.ports);
    if (!ports.length) return;
    $('wm-t').textContent = ports.length === 1 ? ports[0].name
      : (spots.length === 1 ? `${ports[0].name} 외 ${ports.length - 1}곳`
        : `다녀온 공항 ${ports.length}곳`);
    const body = $('wm-body');
    body.innerHTML = wsheetHtml(spots);
    body.scrollTop = 0;
    const d = $('wm-dlg');
    if (!d.open) d.showModal();
  }

  function passportHtml() {
    if (!trips.length) return '';
    /* ★국기는 **나라마다 하나씩**, 최근에 간 순으로 세운다.
       ★전에는 여행마다 한 장씩 쌓아 '몇 번 갔는지' 를 보여 줬는데, 여행 38개면 43장이
         되어 부채가 두 줄로 넘치고 같은 국기가 열세 번 나왔다 — 되풀이는 그림이 아니라
         소음이었다(2026-09-03). '몇 번' 은 해마다의 머리띠와 여행 카드가 이미 말한다.
       ★trips 가 이미 최신순(start_on desc)이라 앞에서부터 겹치는 것만 걷으면
         **가장 최근에 간 나라가 앞**에 선다 — 순서가 곧 최근성이다.
       ★겹치는 폭도, 한 줄로 둘지 두 줄로 나눌지도 그려진 뒤에 재서 정한다(fitFlags).
         그래서 여기서는 한 줄로만 내보낸다. */
    const flags = [...new Set(trips.flatMap(t => U.flags(t.country)))];
    /* '나라 N' 은 가짓수다 — 이건 겹치는 것을 걷는다 */
    const countries = new Set(trips.flatMap(t => U.codeList(t.country)).filter(c => U.flag(c)));
    /* 도시는 **적힌 대로** 센다. 여러 여행에서 같은 도시를 적었으면 한 번만 센다. */
    const cities = new Set();
    trips.forEach(t => U.cityList(t.cities).forEach(c => cities.add(c)));
    const n = { countries: countries.size, cities: cities.size, days: 0 };
    trips.forEach(t => {
      if (t.start_on && t.end_on) {
        n.days += Math.round((Date.parse(t.end_on) - Date.parse(t.start_on)) / DAYMS) + 1;
      }
    });
    /* ★★'장소' 를 빼고 '비행' 을 넣었다. 장소는 좌표로 겹치는 것을 걷어 센 수였는데,
       바로 위 지도가 말하는 것과 아무 상관이 없었다. 비행은 **지도에 그린 그 선들**을
       센 것이다 — 그림과 숫자가 같은 것을 말한다.
       ★여행마다 서울 오가는 두 번 + 여행 안에서 갈아탄 것. 우리 기록으로 셀 수 있는
         구간이라, 경유가 있었으면 그건 한 번으로 센다. */
    /* 이름으로 가려내는 일은 이제 서버가 한다(supabase/home.sql) — 여기서는 창 밖으로
       나가는 점만 걷는다. 규칙을 두 곳에 두지 않는다. */
    const air = shape.air.filter(r => WORLD.at(r.lat, r.lng));
    const paths = legsOf(air);
    n.flights = paths.flown;
    /* 값이 0 인 칸은 세우지 않는다 — 빈 칸의 이름을 읽히게 두지 않는다 */
    /* ★나라와 도시는 **적힌 대로**다. 전에는 통화에서 유추하고 좌표를 15km 로 묶어
       어림했는데, 간사이공항이 오사카·교토와 나란히 '한 지역' 으로 섰다 — 공항은
       지나온 문이지 다녀온 곳이 아니다. 공항만 붙이고 교토는 가르는 반경은 35~42km
       사이 7km 창뿐이고 그건 간사이에만 맞는 값이었다(인천 50km · 나리타 60km).
       **여권에 설명이 필요한 칸을 두지 않는다** — 사람이 한 번 적는 편이 낫다. */
    /* 라벨은 영문이다 — 진짜 여권이 그렇다(한국 여권도 모든 칸이 국·영문 병기다).
       아래 MRZ 도 로마자라 둘이 한 덩어리로 읽힌다. */
    const grid = [
      ['COUNTRIES', n.countries], ['CITIES', n.cities], ['FLIGHTS', n.flights], ['DAYS', n.days],
    ].filter(([, v]) => v);
    if (!grid.length) return '';

    return `<section class="pass">
      ${worldHtml(air, paths)}
      ${flags.length ? `<div class="pflagwrap" aria-hidden="true"><div class="pflags">${
        flags.map(f => `<span><b>${f}</b></span>`).join('')}</div></div>` : ''}
      ${pheadHtml()}
      <dl class="pgrid">${grid.map(([k, v]) =>
        `<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl>
      <p class="pmrz" aria-hidden="true">${mrzLines(grid).map(esc).join('<br>')}</p>
    </section>`;
  }

  /* ★★**글자 하나에 칸 하나.** 이게 쪽자판이다 — 배경에 격자를 깔아 두는 것으로는
     안 된다(그건 글자 뒤 벽지지 칸이 아니다. 2026-09-04에 그렇게 만들었다가 되돌렸다).
     한글은 음절이 정사각형이라 라틴 숫자와 같은 칸에 그대로 앉는다. */
  /* ★★칸 수를 **미리 잡는다.** 글자가 없는 자리에도 빈 칸이 남는다 — 진짜 판이
     그렇게 생겼고(빈 칸이 격자로 보이는 것), 그래야 줄마다 칸이 같은 자리에 선다.
     넘치면 거기서 끝난다: 판은 늘어나지 않는다. */
  const cells = (str, n) => {
    const ch = [...String(str)];
    const len = n || ch.length;
    let out = '';
    for (let i = 0; i < len; i++) out += `<i>${i < ch.length ? esc(ch[i]) : ''}</i>`;
    return out;
  };
  /* ★★한 줄을 **끝에서 끝까지** 칸으로 채운다. 글자가 없는 자리에도 칸이 남고,
     그 빈 칸들이 판을 판으로 보이게 한다 — 진짜 판이 그렇게 생겼다.
   ★칸은 묶음마다 센다. 묶음 사이는 빈 칸이 아니라 **틈**이라, 한 줄이 하나의
     격자가 아니라 따로 걸린 판 여럿이다(css 의 .tg 참고).
     윗줄: 날짜 11(08.29-08.31) · 국가코드 2 · 며칠 2 · 몇 곳 3
   ★★국가코드도 **두 칸**이다(2026-09-07, 셋이었다). 아랫줄 국기판이 이미 두 장이라
     — 나라 셋짜리 여행이 서른여덟 중 하나뿐이라 셋째 칸이 그만큼 비어 있었다 —
     윗줄만 셋이면 같은 것을 세는 두 칸이 서로 다른 폭으로 선다. 셋째 나라는 두
     줄 다 안 적히고, 그건 여행 설정에 그대로 남아 있다. */
  const DATE_COLS = 11, CC_COLS = 2;
  /* ★국기판은 **늘 두 장**(자리 고정), 이름은 늘 열여섯 칸(칸 폭은 css 가 화면에 맞춰 나눈다).
     자리를 고정하는 것은 줄마다 이름이 같은 데서 시작하게 하려는 것이니 못 박되,
     ★세 장은 너무 컸다 — 가로판 셋이 88px, 줄의 28% 였다(2026-09-04 아이폰 실물).
       두 장으로 줄여 58px. **셋째 나라는 윗줄 뱃지에 그대로 있으므로 잃는 것이 없다** —
       국기는 그림이고 뱃지는 글자라, 몇 나라였는지는 어차피 뱃지가 말한다. */
  const FLAG_COLS = 2, NAME_COLS = 16;

  /* 칸을 cols 개 만들고 자리를 정해 글자를 꽂는다. 안 꽂힌 칸은 빈 채로 남는다.
     자리가 음수면 오른쪽 끝에서 센다.
     ⚠ cols 는 **필수**다. 예전엔 `n || COLS` 였는데 COLS 를 묶음별 상수로 쪼개면서
       그 이름이 사라졌다 — 인자를 빠뜨리면 조용히 비는 게 아니라 던진다. */
  function row(parts, cols) {
    const slot = new Array(cols).fill(null);
    parts.forEach(function (part) {
      var at = part[0], str = part[1], cls = part[2] || '';
      /* 배열로 주면 한 원소가 한 칸이다 — 'JP' 두 글자를 한 칸에 넣을 때 쓴다. */
      var ch = Array.isArray(str) ? str : Array.from(str == null ? '' : String(str));
      /* 자리가 'r' 이면 오른쪽 끝에 붙인다 — 수는 자릿수가 맞아야 읽힌다(6 과 10 의 일의 자리가
         같은 줄에 서야 한다). 음수면 끝에서 센다. */
      var from = at === 'r' ? Math.max(0, cols - ch.length) : (at < 0 ? cols + at : at);
      ch.forEach(function (c, i) { if (from + i < cols) slot[from + i] = [c, cls]; });
    });
    return slot.map(function (v) {
      return v ? '<i class="' + v[1] + '">' + esc(v[0]) + '</i>' : '<i></i>';
    }).join('');
  }

  /* 나라 — 판에서는 국기도 쪽자 한 장이다. 못 그리는 기계에서는 두 글자 코드가
     한 칸에 들어간다(칸이 좁으므로 css 가 글자를 줄인다).
     ★한 나라가 **한 칸**이다. 예전엔 이어 붙인 문자열을 넘겼는데, 국기를 못 그리는
       기계에서는 'KR' 이 K·R 두 칸으로 쪼개졌다(2026-09-04). 배열로 넘겨 칸을 못 박는다.
     ⚠ 자르는 수는 FLAG_COLS 에서 받는다. 3 으로 박아 뒀더니 판은 두 칸인데 셋째
       나라를 만들어 넘기고 row() 가 조용히 버렸다 — 어긋날 자리를 없앤다. */
  /* ★★못 그리는 기계에서는 **칸을 비운다**(2026-09-06). 두 글자 코드를 대신 넣고
     있었는데, 바로 윗줄 codeChars 가 같은 코드를 이미 적고 있어서 윈도우에서는 판이
     줄마다 'CN … CN' 하고 더듬었다. 여기 칸은 **그림 자리**다 — 그림을 못 그리면
     비는 것이 맞고, 나라가 무엇인지는 윗줄이 이미 말했다. 칸 수는 그대로라
     이름이 서는 x 는 어느 기계에서나 같다. */
  function flagChars(country) {
    if (!canDrawFlags()) return [];
    return U.codeList(country).filter(c => U.flag(c))
      .slice(0, FLAG_COLS).map(c => U.flag(c));
  }

  /* 국가코드 뱃지 — 국기와 **따로** 선다. 국기는 이름 앞에서 그림으로 알려 주고,
     이 두 글자는 날짜 옆에서 편명처럼 읽힌다. 안내판의 항공사 코드 자리다.
     한 나라가 한 칸이므로 배열로 넘긴다(위와 같은 이유). */
  function codeChars(country) {
    return U.codeList(country).slice(0, CC_COLS);
  }


  /* ── 여행 목록 = 출발 안내판 ────────────────────────────────────────────
     **목적지와 날짜가 줄줄이 선 목록**이라 애초에 공항 출발 안내판과 같은 물건이다.
     칸이 고정되면 눈이 세로로 훑는다 — 카드마다 이름·날짜·레일이 제 자리를 잡고 있을
     때는 '작년 몇 월에 어디' 를 찾으려면 카드를 하나씩 읽어야 했다.
     Date · Trip · Days 셋. 돌아온 날짜는 안 적는다 — 출발일과 기간이 있으면 그 날이
     나오고, 같은 사실을 두 칸에 적지 않는다.
   ★★국기를 **여행 이름과 한 칸에** 넣는다. 제 칸을 주면 나라가 하나뿐인 여행에서
     국기 뒤가 40px 넘게 비는데, 그건 여백이 아니라 빈칸이다 — 이름 바로 앞에 붙이면
     '어디로' 와 '무슨 여행' 이 한 덩이로 읽히기도 한다(2026-09-04).
   ★금액은 뺐다. 목록에서 고르는 데 쓰는 값이 아니다 — 비용 탭이 그 일을 한다.
   ★'몇 곳' 은 **레일 옆**에 둔다. 레일이 곧 그 곳들을 찍은 그림이라 수와 그림이
     나란히 서고, 위 줄은 날짜·이름·기간 셋으로 조용해진다(2026-09-04).
   ★★미니 레일을 뺐다(2026-09-04). 카드가 90px 이던 시절 빈자리를 채우던 것인데,
     줄이 41px 이 되면서 들어갈 자리가 없다. 그 일은 이제 '기간' 과 '기록' 이 맡는다.
   ★바탕의 큰 국기도 뺐다. 국기가 제 칸을 얻었으니 바탕에 또 깔면 같은 말을 두 번 한다. */
  function card(t, phase) {
    /* 결제 줄을 빼고 세는 일은 서버가 한다(supabase/home.sql) — 부모의 날짜를
       물려받아 두 번 세어지던 그 줄들이다. 여기 오는 stops 는 이미 장소 줄만이다. */
    const info = sby.get(t.id) || { stops: 0, days: [] };
    const kindsOf = new Map(info.days || []);      // 날짜 → 그날의 구분들(앞 넷)
    const nDays = U.tripDays(t);

    /* ★★미니 레일을 되살렸다(2026-09-04). 안내판으로 바꾸면서 뺐다가, 줄 **밑에
       한 줄로 길게** 까니 자리를 다투지 않고 들어간다 — 항공편 스트립처럼 읽힌다.
       칸 셋 아래를 통째로 가로지르므로 카드 시절보다 오히려 길다. */
    const days = dayList(t, (info.days || []).map(x => x[0]));
    /* 칸이 좁아지면 점을 줄인다. 21일 여행이면 칸이 13px 인데 점 넷은 26px 라 넘친다 —
       그때는 '무엇이 있나' 대신 '있나 없나' 까지만 말한다. */
    const maxDots = days.length > 12 ? 1 : days.length > 7 ? 2 : 4;
    /* 일정이 하나도 없으면 레일을 세우지 않는다 — 빈 칸만 늘어선 회색 선이 스무 줄
       서면 고장 난 것처럼 보인다. 레일이 뜬다는 것 자체가 '계획이 있다' 는 뜻이 된다. */
    const rail = (days.length && info.stops) ? `<span class="mrail" aria-hidden="true">${days.map(d => {
      const ks = kindsOf.get(d) || [];
      return ks.length
        ? `<span class="md">${ks.slice(0, maxDots).map(k =>
            `<i style="--k: var(--${U.kvar(k)})"></i>`).join('')}</span>`
        : '<span class="md is-empty"></span>';
    }).join('')}</span>` : '';

    /* ★상태 칸을 따로 세웠다가 뺐고(2026-09-04), 날짜 옆에 되돌렸던 조각(D-4 · 1일차)도
       뺐다(2026-09-07). 서른여덟 줄 중 둘에만 뜨는 값이라 그 둘만 다른 짜임이 됐고,
       정작 말하려던 '이게 지금 그 여행이다' 는 코발트 띠가 이미 하고 있었다 —
       같은 말을 두 가지 물건으로 하면 줄이 흔들린다. */
    /* ★단추의 **이름을 따로 준다**. 안 주면 낭독기가 칸 마흔 개를 이어 붙여
       '02.14-02.21US8days2places US하와이' 로 읽는다 — 판은 눈으로 보는 물건이고,
       귀로 듣는 사람에게는 한 문장이어야 한다. 칸들은 통째로 감춘다(aria-hidden). */
    const say = [esc(t.name), t.start_on ? U.md(t.start_on) + (t.end_on ? ' ~ ' + U.md(t.end_on) : '') : '',
                 nDays ? nDays + '일' : '', info.stops ? info.stops + '곳' : '',
                 phase === 'now' ? '지금 가 있는 여행' : '']
                .filter(Boolean).join(', ');
    const cc = codeChars(t.country);
    return `<button class="trip${phase === 'now' ? ' is-now' : ''}" type="button"
      data-id="${esc(t.id)}" aria-label="${esc(say)}">
      <span class="ttop" aria-hidden="true">
        <span class="tg">${row([[0, t.start_on
          ? U.md(t.start_on) + (t.end_on ? '-' + U.md(t.end_on) : '') : '', 'dt']], DATE_COLS)}</span>
        <span class="tg tcc">${row([[0, cc, 'cc']], CC_COLS)}</span>
        <span class="tnum">${row([['r', nDays || '', 'dy']], 2)}<em>days</em></span>
        <span class="tnum">${row([['r', info.stops || '', 'st']], 3)}<em>places</em></span>
      </span>
      <span class="tnm" aria-hidden="true">${(() => {
        /* ★국기를 **이름 앞**에 붙인다(2026-09-04). 윗줄 날짜 뒤에 뒀더니 '언제' 와
           '어디' 가 한 줄에서 붙어 버렸는데, 이름 앞에 오면 국기가 이름의 표지가 된다. */
        const fl = flagChars(t.country);
        /* 국기판과 이름판을 따로 건다 — 사이의 틈이 둘을 갈라 준다.
           국기판이 늘 두 장이라 이름은 나라가 몇이든 같은 데서 시작한다. */
        return '<span class="tg tfl">' + row([[0, fl, 'fl']], FLAG_COLS) + '</span>'
             + '<span class="tg">' + row([[0, t.name, 'nm']], NAME_COLS) + '</span>';
      })()}</span>
      ${rail}
    </button>`;
  }



  /* 카드에 세울 날짜. 기간이 있으면 **빈 날도 센다** — 비었다는 것도 여행의 모양이다.
     기간이 없으면 일정이 적힌 날만(없는 날을 지어낼 근거가 없다). 너무 길면 접는다. */
  function dayList(t, dates) {
    const has = [...new Set(dates)].sort();
    if (!t.start_on || !t.end_on) return has.slice(0, 21);
    const out = [];
    for (let d = t.start_on; d <= t.end_on && out.length < 21; d = U.addDays(d, 1)) out.push(d);
    return out;
  }
  /* ★★못 받은 셈을 **다시 묻는다.** 지우지 않는 것만으로는 모자랐다 — 첫 화면에서
     흘려지면 지킬 것도 없어서 여권과 카드의 숫자가 통째로 빠진 채 굳는다.
     LTE 에서 두 요청을 나란히 보내면 하나가 흘려지는 일이 있다(2026-09-02 폰에서
     '나라 1 · 일 3' 만 뜨고 지역·장소·쓴 돈이 없었다). 조용히 비워 두느니 다시 묻는다.
     ★두 번까지만. 계속 안 되면 네트워크가 없는 것이고, 그때는 목록만으로도 앱은 쓸 수 있다. */
  let shapeTries = 0;
  function retryShape() {
    if (shapeTries >= 2) {
      /* ★포기는 위 ★ 가 정한 것이지만, **포기했다는 말은 해야 한다**(2026-12-19 감사).
         모양이 없으면 세계지도가 통째로 사라지고 카드에서 곳 수와 쓴 돈이 빠지는데,
         화면은 아무 말도 안 해서 '아직 아무 데도 안 갔다' 처럼 보인다 — 목록을 못 받은
         경우에는 진작 이렇게 알리고 있었다(render 의 stale). 같은 자리에 같은 문법으로. */
      if (!staleWhy) { staleWhy = 'shape'; render(); }
      return;
    }
    shapeTries += 1;
    setTimeout(async () => {
      const again = await DB.trips.shape().catch(() => null);
      if (again && again.trips && again.trips.length) {
        setShape(again); shapeTries = 0; render();
      } else if (!again) {
        retryShape();
      }
    }, 900 * shapeTries);
  }

  /* ★★**여행에서 홈으로 나올 때 모양을 다시 받는다**(2026-12-03).
     DB.trips.shape() 를 부르는 자리가 **부팅과 '다시 시도' 단추 둘뿐**이었다.
     그래서 여행을 새로 만들어도 카드만 서고(createTrip 은 trips.list() 만 다시 받는다)
     **세계지도의 점·카드의 곳 수·미니 레일은 다음에 앱을 켤 때까지 그대로**였다.
     충칭(2026-12-04)을 넣고 "지도에 점이 안 뜬다, 당일이 되어야 뜨나" 로 드러났다 —
     날짜 조건은 서버에도 화면에도 없다. 그냥 다시 안 받고 있었다.
   ★왜 '홈으로 나올 때' 인가: 모양을 바꾸는 일(여행 만들기·일정 줄 넣고 고치기·여행
     지우기)은 **전부 여행 안에서** 일어나고, 그 결과를 보는 곳은 홈 하나다. 여기 한
     자리면 plan.js·crew.js 를 건드리지 않고 다 받는다.
   ★retryShape 과 다르다 — 그건 '못 받았다' 를 메우는 것이고, 이건 '달라졌다' 를
     따라가는 것이다. 그래서 실패해도 조용히 둔다(갖고 있는 것이 멀쩡한 값이다).
   ★**달라졌을 때만 다시 그린다.** 홈 판이 노드 2,300개라 ← 를 누를 때마다 다시
     그리면 그 값을 치르고도 화면은 똑같다. 게다가 go() 가 방금 되돌려 놓은 스크롤
     자리를 흔든다 — 바뀐 게 있을 때만 그리고, 그때도 자리를 붙잡아 둔다. */
  let shapeBusy = false;
  async function refreshShape() {
    /* 로그인 전이면 shape() 가 빈 것을 돌려준다 — 그걸로 덮으면 멀쩡한 사본이 날아간다 */
    if (shapeBusy || DB.mode() !== 'cloud') return;
    shapeBusy = true;
    try {
      const sh = await DB.trips.shape();
      if (!sh) return;                      // 못 받았다 — 갖고 있던 것을 그대로 둔다
      const before = JSON.stringify(shape);
      setShape(sh);
      Outbox.homeSet(trips, sh);            // 끊긴 곳에서 열 사본도 같이 새로
      if (JSON.stringify(shape) === before) return;
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
    } catch (e) { /* 조용히 — 다음에 나올 때 또 받는다 */ }
    finally { shapeBusy = false; }
  }

  // ── 여행 불러오기 ─────────────────────────────────────────────────────
  /* ★★**한 번에 하나만 돈다.** refresh 를 두 군데서 부른다 — boot 가 마지막에 부르고,
     DB.onAuth 도 부른다. 평소에는 인증 상태가 안 바뀌어 onAuth 가 조용하지만,
     로그인하고 돌아온 길에서는 둘 다 울려서 목록을 두 번 받고 두 번 그렸다
     (판이 노드 2,300 개라 그냥 넘길 낭비가 아니고, 두 번째가 첫 번째의 DOM 을
      덮어써서 넘어가던 쪽자가 사라지기도 했다).
   ★가드는 load 에 건다 — 받아 오고 그리는 일이 여기 다 모여 있고, 다른 길
     (trip:changed 등)은 load 를 거치지 않으므로 막히지 않는다. */
  let loading = false;
  async function load(openBest) {
    if (loading) return;
    loading = true;
    try {
      /* 둘을 나란히 부른다 — 카드가 '여행의 모양' 을 그리려면 둘 다 있어야 하고,
         차례로 부르면 첫 화면이 두 번 왕복만큼 늦어진다. */
      /* ★★첫 질의만 **한 번 더** 해 본다(2026-09-28). 오래 닫아 둔 뒤 열면
         supabase-js 가 토큰을 갱신하고 방금 찍힌 그 토큰으로 곧바로 여기를 부르는데,
         PostgREST 시계가 몇 초 뒤처져 있으면 `JWT issued at future [PGRST303]` 로
         막힌다. 잠시 뒤면 저절로 되는 오류라 사람에게 '다시 시도' 를 누르게 할
         까닭이 없다 — 그 단추가 듣는다는 것이 곧 기다리면 된다는 증거다.
       ★**여기만** 한다. 부팅 뒤 첫 질의는 늘 이것이고(일정은 목록을 받은 뒤에 연다),
         다른 자리는 아래 '사본으로 물러나기' 가 받아 준다.
       ★끊긴 것이면 기다리지 않는다 — 1.5초를 세도 달라질 게 없고 사본이 바로 있다. */
      let got;
      try { got = await Promise.all([DB.trips.list(), DB.trips.shape()]); }
      catch (e) {
        if (!Outbox.retriable(e) || Outbox.isOffline(e)) throw e;
        await new Promise(r => setTimeout(r, 1500));
        got = await Promise.all([DB.trips.list(), DB.trips.shape()]);
      }
      const [list, sh] = got;
      trips = list;
      /* ★못 받았으면(null) **갖고 있던 것을 지우지 않는다.** 빈 배열로 덮으면 카드가
         '일정 N'과 합계를 잃고 통화 코드만 남는데, 화면은 아무 말도 안 하므로
         돈을 안 쓴 여행처럼 보인다. 목록 자체는 list 로 이미 그릴 수 있다. */
      if (sh) setShape(sh); else retryShape();
      staleWhy = null; homeErr = null;
      /* 끊긴 곳에서 열 수 있게 사본을 남긴다 — 일정이 이미 하는 일을 목록에도 한다 */
      Outbox.homeSet(trips, sh);
    } catch (e) {
      /* ★★**마지막으로 받아 둔 목록으로 연다**(2026-09-17). 전에는 여기서 곧장
         물러났고, 그래서 끊긴 곳에서 앱을 처음 열면 목록도 없고 진행 중인 여행으로
         들어가지도 못했다 — 이 앱이 오프라인을 위해 만든 것이 전부 여기서 막혔다.
         일정 탭은 진작 이렇게 하고 있었다(plan.js 의 reload). */
      /* ★isOffline 이 아니라 retriable 이다(2026-09-28). 멀쩡한 사본을 들고도
         빈 화면을 세우던 자리다 — 사본은 '끊겼을 때' 가 아니라 **'못 받았을 때'**
         쓰는 것이다. 진짜 거절(RLS 등)만 아래 안내로 보낸다. */
      const c = Outbox.retriable(e) ? Outbox.homeGet() : null;
      if (c) {
        trips = c.trips || [];
        setShape(c.shape);
        staleWhy = Outbox.isOffline(e) ? 'offline' : 'fail';
      } else {
        trips = [];
        homeErr = e;
        /* ★★**여기서 그려야 한다**(2026-09-17). 전에는 안내를 #trips 에 직접 써 넣고
           곧장 돌아갔는데, 그 판은 아직 hidden 이라 첫 진입이면 화면이 통째로 빈다
           (실측: app 은 켜졌는데 높이 0, body.innerText 가 빈 문자열). '다시 시도'
           단추까지 그 숨은 판 안이라 나갈 길이 아예 없었다.
         ★안내를 **여기서 쓰지 않는다.** 써 봐야 바로 아래 render→renderTrips 가
           '예정 없음' 판으로 덮어쓴다 — 못 받은 것을 없는 것이라고 말하는 셈이다.
           홈이 어떤 얼굴을 할지는 renderTrips 한 곳에서만 정한다. */
        render();
        return;
      }
    } finally { loading = false; }
    /* 주소에 여행이 적혀 있으면 그것이 이긴다. 아무것도 안 적혀 있을 때만
       진행 중인 여행으로 바로 들어간다 — 목록을 보러 온 사람을 끌고 가지 않는다. */
    if (openBest && !tripId) {
      const now = trips.find(t => phase(t) === 'now');
      if (now) { go(now.id, 'plan', true); return; }
    }
    /* ★환율을 여기서 미리 받지 않는다. 목록에서 금액을 빼고 나니(2026-09-04) 이 화면에
       돈을 쓰는 데가 없어서, 홈을 열 때마다 아무도 안 읽는 왕복을 하고 있었다.
       비용·일정 탭은 저마다 FXS.ensure 를 부른다 — 필요한 데서 받으면 된다. */
    render();
  }

  // ── 폼 ────────────────────────────────────────────────────────────────
  function busy(on, msg) {
    $('new-save').disabled = on;
    $('new-err').textContent = msg || '';
  }

  /* ── 항공편으로 채우기 ──────────────────────────────────────────────────
     ★★여행은 대개 **표를 사면서** 세워진다. 그때 손에 있는 것은 편명과 날짜뿐인데,
       거기서 나라·기간·통화와 공항 줄이 다 나온다 — 손으로는 좌표까지 넣기 어렵다.
     ★★편을 **차례로 적는다.** 이름표는 자리가 정한다: 첫 줄이 가는 편, 끝 줄이
       오는 편, 사이가 경유. 무엇인지 고르게 하지 않는다 — 순서가 이미 말한다.
     ★★공항 줄은 **집이 아닌 쪽**만 만든다. 인천은 일정 줄로 안 넣는다는 규칙이
       이미 있고(worldHtml 의 HOME 주석), 지금 적힌 서른한 줄에도 인천이 없다.
       한 편에서 뜬 곳·내린 곳 둘 다 보되, 같은 공항이 같은 날 두 번 나오면
       한 줄로 친다(경유는 내린 시각으로 남긴다).
     ★★나라는 **지나온 곳을 다 넣는다.** 바르셀로나 여행이 ES,PT,**QA** 로 적혀
       있다 — 도하는 갈아탄 곳이지만 이 앱에서는 다녀온 곳이고 지도의 한 점이다.
     ★통화는 **제일 오래 머문 나라**에서 온다. 도하 두 시간과 바르셀로나 열흘 중
       어느 쪽이 이 여행의 돈인지는 머문 시간이 말한다.
     ★공항 줄은 여기서 안 만든다 — 여행이 아직 없어서 붙일 곳이 없다. 담아 두었다가
       createTrip 이 여행을 만든 뒤에 넣는다. */
  const HOME_CC = 'KR';
  let flightRows = [];
  let legs = [{ no: '', on: '' }, { no: '', on: '' }];

  function readLegs() {
    const el = $('new-fl-list');
    [...el.querySelectorAll('.flleg')].forEach((r, i) => {
      if (!legs[i]) return;
      legs[i].no = r.querySelector('.flno').value;
      legs[i].on = r.querySelector('.fldt').value;
    });
  }

  /* ★★이름표('가는 편·경유·오는 편')를 걷었다(2026-09-07). **쓰지 않는 말이었다** —
     나라도 기간도 통화도 공항 줄도 전부 편명에서 나오고, 셈 어디에도 그 구분이
     안 들어간다. 화면에만 있던 이름이라 사람에게 분류를 시키고 있었던 셈이다.
   ★순서도 안 묻는다. 받아 온 편을 **뜬 시각으로 정렬**하니 아무 데나 적어도 된다. */
  /* ★★두 줄이 **바닥**이다(2026-09-07). 왕복이 예사고 편도는 드물다 — 두 줄일 때는
     지우기를 감춘다. 안 채운 줄은 어차피 셈에서 빠지므로(filter) 편도라도 한 줄을
     비워 두면 그만이고, 그러면 '지울 수 있는데 지우면 안 되는 줄' 이 없다.
     ⚠ **감추되 자리는 남긴다**(visibility). 아예 안 그리면 세 번째 줄을 더할 때
       날짜 칸이 34px 씩 홱 줄어든다 — 줄 수가 바뀌었을 뿐인데 칸이 움직인다. */
  function drawLegs() {
    $('new-fl-list').classList.toggle('nodel', legs.length <= 2);
    $('new-fl-list').innerHTML = legs.map((g, i) => `<div class="flleg">
        <input class="flno" type="text" inputmode="latin" maxlength="8" autocomplete="off"
               spellcheck="false" placeholder="편명" aria-label="편명" value="${U.esc(g.no)}">
        <input class="fldt" type="date" aria-label="탑승일" value="${U.esc(g.on)}">
        <button class="act" type="button" data-rm="${i}"
          aria-label="이 편 지우기">${U.icon('x')}</button>
      </div>`).join('');
  }

  /* 편명을 한 꼴로 편다. **칸에 되써 준다** — 서버도 같은 일을 하지만(api/flight.js),
     그러면 화면에는 'ke 123' 이 남아서 방금 무엇을 물어본 것인지가 안 보인다. */
  const normNo = v => String(v || '').toUpperCase().replace(/[\s-]/g, '');

  /* 한 편에서 나오는 공항 줄. 집 쪽은 뺀다. */
  function rowsOfLeg(f) {
    return [f.to, f.from]
      .filter(a => a && a.cc !== HOME_CC && a.on)
      .map(a => ({
        on_date: a.on, at_time: a.time || null,
        /* 공항은 지나온 문이라 '이동' 이다 — 지금 적혀 있는 서른한 줄이 다 그렇다 */
        kind: '이동',
        /* 이름은 이미 한글이다 — api/_wikidata.js 가 코드로 찾아 붙여 보낸다 */
        name: a.name,
        lat: a.lat, lng: a.lng,
      }));
  }

  async function fillFromFlight() {
    readLegs();
    const msg = $('new-fl-msg');
    const use = legs.map(g => ({ no: normNo(g.no), on: g.on })).filter(g => g.no && g.on);
    if (!use.length) { msg.className = 'hint'; msg.textContent = '편명과 타는 날을 적으세요.'; return; }

    $('new-fl-go').disabled = true;
    msg.className = 'hint';
    msg.textContent = '찾는 중…';
    flightRows = [];
    try {
      const got = [];
      for (const g of use) got.push(await DB.flight(g.no, g.on));
      /* ★뜬 시각 순으로 세운다 — 적은 차례가 아니라 **탄 차례**가 이 여행의 순서다.
         그러면 폼에서 위아래를 맞출 일이 없다(경유를 나중에 떠올려 밑에 적어도 된다). */
      const at = a => (a.on || '') + 'T' + (a.time || '00:00');
      got.sort((x, y) => (at(x.from) < at(y.from) ? -1 : 1));

      /* 공항 줄 — 같은 공항이 같은 날 두 번 나오면 한 줄로 친다(경유의 내림·뜸) */
      const byKey = new Map();
      got.forEach(f => rowsOfLeg(f).forEach(r => {
        const k = r.name + '|' + r.on_date;
        if (!byKey.has(k)) byKey.set(k, r);
      }));
      flightRows = [...byKey.values()].sort((a, b) =>
        (a.on_date + (a.at_time || '')) < (b.on_date + (b.at_time || '')) ? -1 : 1);

      /* 나라 — 지나온 곳을 다 넣는다(바르셀로나 여행의 QA 가 그렇게 적혀 있다) */
      const ccs = [];
      got.forEach(f => [f.from, f.to].forEach(a => {
        if (a && a.cc && a.cc !== HOME_CC && !ccs.includes(a.cc)) ccs.push(a.cc);
      }));
      if (ccs.length) newPick.set(ccs.join(','));

      /* 기간 — 첫 편이 뜬 날부터 **마지막 편이 내린 날**까지.
         ★집에 닿았을 때만 적도록 걸어 봤다가 풀었다(2026-09-07). 가는 편만 적어
           두면 하루짜리가 되는 건 맞지만, 그건 **아직 안 적은 것**이지 틀린 값이
           아니다 — 오는 편을 적으면 그 자리에서 늘어나고, 안 적어도 사람이 고친다.
           빈 칸으로 두는 쪽이 오히려 뭘 해야 하는지 안 보인다. */
      const first = got[0], last = got[got.length - 1];
      if (first.from.on) $('new-from').value = first.from.on;
      if (last.to.on) $('new-to').value = last.to.on;

      /* 통화 — **제일 오래 머문 나라**. 도하 두 시간과 바르셀로나 열흘을 가른다.
         ⚠ 머문 시간을 못 재는 경우(편이 하나)는 그 편의 도착지가 답이다. */
      const stamp = (on, t) => Date.parse(`${on}T${t || '00:00'}:00Z`);
      let bestCc = got[0].to.cc, best = -1;
      got.forEach((f, i) => {
        const nxt = got[i + 1];
        const stay = nxt ? stamp(nxt.from.on, nxt.from.time) - stamp(f.to.on, f.to.time) : -1;
        if (f.to.cc !== HOME_CC && stay > best) { best = stay; bestCc = f.to.cc; }
      });
      const cur = U.curOf(bestCc);
      if (cur) $('new-cur').value = cur;

      /* ★무엇이 들어왔는지 **그대로 읽어 준다.** '채웠습니다' 만 적으면 무엇을
         확인해야 하는지 모른 채 저장하게 된다. */
      const eng = flightRows.filter(r => !/공항$/.test(r.name));
      msg.className = 'hint ok';
      msg.textContent = flightRows.map(r => `${r.name}${r.at_time ? ' ' + r.at_time : ''}`).join(' · ')
        + ' · 나라와 기간을 채웠습니다.'
        + (eng.length ? ' 공항 이름이 영어로 들어왔습니다 — 만든 뒤 일정에서 고쳐 주세요.' : '');
    } catch (e) {
      flightRows = [];
      msg.className = 'hint';
      msg.textContent = e.message;
    } finally {
      $('new-fl-go').disabled = false;
    }
  }

  function resetFlight() {
    legs = [{ no: '', on: '' }, { no: '', on: '' }];
    flightRows = [];
    drawLegs();
    $('new-fl-msg').textContent = '';
    $('new-fl-msg').className = 'hint';
    $('new-fl').open = false;
  }

  async function createTrip(ev) {
    ev.preventDefault();
    busy(true, '');
    try {
      const t = await DB.trips.create({
        /* 안 적으면 도시를 잇는다 — U.tripName 의 주석에 왜인지 적어 두었다 */
        name: U.tripName($('new-name').value, $('new-cities').value),
        start_on: $('new-from').value || null,
        end_on: $('new-to').value || null,
        base_cur: $('new-cur').value,
        country: newPick.get(),
        cities: $('new-cities').value,
      });
      /* ★공항 줄은 여행이 생긴 뒤에 붙인다. **하나가 실패해도 여행은 남긴다** —
         여행을 되돌리면 사람이 방금 적은 것이 통째로 사라진다. 못 넣은 것만 말한다. */
      let failed = 0;
      for (const r of flightRows) {
        try { await DB.items.create(t.id, r); } catch (err) { failed += 1; }
      }
      $('new').reset();
      newPick.set('');
      resetFlight();
      $('new-dlg').close();
      /* ★만든 사람은 트리거가 첫 멤버로 넣는다. 그게 없으면 방금 만든 여행이
         정책에 걸려 자기 눈에도 안 보인다 — 목록을 다시 받아 그 사실을 확인한다. */
      trips = await DB.trips.list();
      if (!trips.some(x => x.id === t.id)) {
        busy(false, '여행은 만들어졌는데 목록에 없습니다 — members.sql 의 트리거를 확인하세요.');
        render();
        return;
      }
      busy(false, '');
      go(t.id, 'plan', true);
    } catch (e) {
      busy(false, e.message);
    }
  }

  async function joinTrip(ev) {
    ev.preventDefault();
    $('join-btn').disabled = true;
    $('join-err').textContent = '';
    try {
      const id = await DB.join($('join-code').value);
      $('join').reset();
      $('join-dlg').close();
      trips = await DB.trips.list();
      go(id, 'plan', true);
    } catch (e) {
      $('join-err').textContent = e.message;
    } finally {
      $('join-btn').disabled = false;
    }
  }

  // ── 게이트 ────────────────────────────────────────────────────────────
  /* ★★로그인 화면이 **이 앱에 대해 아무것도 말하지 않았다** — 검은 바탕에 글자 세 줄이
     전부였다(2026-09-04). 정작 이 앱의 서명인 세계지도는 여권 카드 안에 있어서
     로그인해야만 보였다. 그 대륙을 첫 화면에 아주 옅게 깐다.
   ★새로 그리는 것이 없다. WORLD.d 는 이미 받아 둔 그 패스고 색도 여권과 같은 --wland 다 —
     같은 그림을 두 번 쓰는 것이지 장식을 하나 더 만드는 것이 아니다.
   ★점도 항로도 안 찍는다. 로그인 전에는 이 사람이 어디를 다녀왔는지 모른다 —
     모르는 것을 그리지 않는다. 움직이지도 않는다: 첫 화면에서 움직이는 것은 소음이다. */
  let gateDrawn = false;
  function drawGateWorld() {
    if (gateDrawn || typeof WORLD === 'undefined') return;
    gateDrawn = true;
    $('gate-world').innerHTML =
      `<svg viewBox="${WORLD.vb}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`
      + `<path class="gland" d="${WORLD.d}"/></svg>`;
  }

  function showGate(msg) {
    drawGateWorld();
    $('gate').hidden = false;
    $('app').hidden = true;
    $('tabs').hidden = true;
    $('gate-err').textContent = msg || '';
  }

  async function refresh() {
    if (DB.mode() !== 'cloud') { showGate(); return; }
    $('gate').hidden = true;
    $('app').hidden = false;
    $('who').textContent = DB.email();

    // 로그인 전에 초대 링크를 열었다면 지금 쓴다
    let pending = null;
    try { pending = sessionStorage.getItem('join1'); } catch (e) {}
    if (pending) {
      try { sessionStorage.removeItem('join1'); } catch (e) {}
      try {
        const id = await DB.join(pending);
        trips = await DB.trips.list();
        go(id, 'plan', true);
        return;
      } catch (e) { /* 코드가 죽었으면 그냥 목록을 보여준다 */ }
    }
    load(true);
  }

  // ── 붙이기 ────────────────────────────────────────────────────────────
  $('signin').addEventListener('click', () => DB.signIn());
  $('signout').addEventListener('click', async () => { await DB.signOut(); trips = []; DB.unwatch(); showGate(); });
  /* 떠다니는 두 단추 ↔ 가운데 팝업. 폼은 팝업 안에 하나씩만 있고 여기서 문을 연다.
     닫기는 ✕·백드롭·Esc 셋 — 뒤 화면 잠금은 CSS(html:has(dialog[open]))가 맡는다. */
  const openDlg = (id, focusId) => {
    const d = $(id);
    d.showModal();
    d.querySelector('.sheetbody').scrollTop = 0;
    if (focusId) setTimeout(() => $(focusId).focus({ preventScroll: true }), 0);
  };
  /* 나라 고르개 둘. crew.js 가 여행 설정 쪽을 쓰므로 전역에 얹어 준다. */
  /* 새 여행 폼에서도 같은 미리보기 — 비워 두면 도시가 이름이 된다(crew.js 와 같은 규칙) */
  $('new-cities').addEventListener('input', () => {
    $('new-name').placeholder = U.tripName('', $('new-cities').value) || '여행 이름';
  });
  U.fillCurs($('new-cur'));     // 목록은 util.js 에 한 벌(U.CURS)
  const newPick = U.countryPicker($('new-country'), $('new-flags'));
  window.SETPICK = U.countryPicker($('set-country'), $('set-flags'));
  /* 통화를 고르면 나라도 대개 정해진다 — 아직 아무것도 안 골랐을 때만 미리 골라 준다.
     사람이 이미 고른 것을 통화 때문에 바꾸지 않는다. */
  $('new-cur').addEventListener('change', () => {
    if (newPick.get()) return;
    const c = U.guessCountry($('new-cur').value);
    if (c) newPick.set(c);
  });
  $('new-open').addEventListener('click', () => {
    $('new-err').textContent = '';
    /* ★날짜 기본값은 **오늘**(2026-09-07). 빈 칸으로 두었더니 '나중에 정해도 된다' 는
       말이 무색하게 매번 둘 다 골라야 했다 — 이 앱은 대개 떠나는 날 언저리에 여행을
       만든다. 하루짜리로 서 있다가 고치면 되고, 안 고쳐도 틀린 값은 아니다.
       ⚠ 이미 적어 둔 값은 안 덮는다(닫았다 다시 열 때 지워지면 안 된다). */
    const today = U.todayISO();
    if (!$('new-from').value) $('new-from').value = today;
    if (!$('new-to').value) $('new-to').value = today;
    openDlg('new-dlg', 'new-name');
  });
  $('join-open').addEventListener('click', () => { $('join-err').textContent = ''; openDlg('join-dlg', 'join-code'); });
  document.querySelectorAll('dialog.dlg').forEach(d => {
    d.querySelector('[data-close]').addEventListener('click', () => d.close());
    d.addEventListener('click', e => { if (e.target === d) d.close(); });   // 배경 누름
  });

  $('new').addEventListener('submit', createTrip);
  $('new-fl-go').addEventListener('click', fillFromFlight);
  $('new-fl-add').addEventListener('click', () => {
    readLegs();
    legs.push({ no: '', on: '' });
    drawLegs();
  });
  $('new-fl-list').addEventListener('click', ev => {
    const b = ev.target.closest('[data-rm]');
    if (!b) return;
    readLegs();
    if (legs.length > 2) legs.splice(+b.dataset.rm, 1);
    drawLegs();
  });
  drawLegs();
  $('join').addEventListener('submit', joinTrip);
  /* 지도 누름. 판은 다시 그려져도 이 판 자체는 그대로라 위임으로 한 번만 건다.
     ★ev.detail 이 0 이면 **키보드로 눌렀다**(Enter·Space). 그때는 겨눈 좌표가 없으니
       전부 연다 — 탭 한 번으로 지도를 통째로 읽을 수 있는 길이기도 하다. */
  $('passport').addEventListener('click', ev => {
    const btn = ev.target.closest('.wmapb');
    if (!btn || !wspots.length) return;
    openWorld(ev.detail ? [nearSpot(btn.querySelector('svg'), ev)].filter(Boolean) : wspots);
  });
  $('wm-close').addEventListener('click', () => $('wm-dlg').close());
  $('wm-dlg').addEventListener('click', e => { if (e.target === $('wm-dlg')) $('wm-dlg').close(); });

  $('back').addEventListener('click', () => go(null, 'plan', true));

  $('trips').addEventListener('click', async e => {
    const retry = e.target.closest('[data-retry]');
    if (retry) {
      retry.disabled = true;
      retry.textContent = '불러오는 중…';
      await load(false);
      return;
    }
    const b = e.target.closest('.trip');
    if (b) go(b.dataset.id, 'plan', true);
  });
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) go(tripId, b.dataset.tab, true);
  });
  /* ★★tablist 의 규약: 탭 **사이**는 탭 키가 아니라 화살표로 옮긴다(2026-09-10).
     탭 키는 '탭줄에서 판으로' 를 뜻하고, 넷 중 어느 것을 고를지는 ←→ 가 맡는다.
     ⚠ 옮기면 그 자리에서 **판까지 바뀐다**(자동 활성화). 판 넷이 이미 다 만들어져
       있어서 옮기는 값이 없기 때문이다 — 무거운 판이면 Enter 를 기다려야 한다.
     ★go() 가 tabindex 를 다시 걸어 주므로(render) 여기서는 focus 만 옮기면 된다. */
  $('tabs').addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1, Home: 'first', End: 'last' }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const at = TABS.indexOf(tab);
    const to = step === 'first' ? 0 : step === 'last' ? TABS.length - 1
             : (at + step + TABS.length) % TABS.length;
    go(tripId, TABS[to], true);
    const b = document.querySelector(`#tabs button[data-tab="${TABS[to]}"]`);
    if (b) b.focus();
  });

  /* 지도의 마커를 누르면 그 일정 줄로 데려간다 — 지도에서 '이게 뭐였지' 가 생기면
     결국 일정 탭으로 돌아가 눈으로 찾게 된다. */
  Maps.onPick(id => {
    go(tripId, 'plan', true);
    setTimeout(() => {
      const el = document.querySelector(`[data-edit="${id}"]`);
      if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
    }, 80);
  });

  /* ── 아웃박스 ────────────────────────────────────────────────────────
     못 보낸 것이 있으면 **화면 어디에 있든** 보인다. 조용히 쌓이면 '적었는데 안 올라갔다' 를
     한참 뒤에야 알게 된다. 눌러서 지금 보낼 수도 있다. */
  function drawObox(n, justOnline) {
    const el = $('obox');
    el.hidden = !n;
    /* ★★띠가 뜨면 떠다니는 ＋ 를 그만큼 올린다. css 에 규칙은 있었는데 **아무도 이
       클래스를 켜지 않아서** 못 보낸 것이 있을 때 ＋ 가 띠 위에 얹혔다(2026-09-03).
       하필 끊긴 곳에서만 겹치는 자리라 여기서 걸리지 않았다. */
    document.body.classList.toggle('has-obox', !!n);
    if (!n) { document.documentElement.style.removeProperty('--h-obox'); return; }
    /* ★★**무엇이** 안 갔는지 적는다(2026-09-10). 개수만으로는 방금 적은 그 줄이
       안전한지 알 수가 없는데, 이 띠가 뜨는 순간이 바로 그것이 궁금한 순간이다.
     ★맨 뒤엣것 하나만 이름을 대고 나머지는 수로 센다 — 띠 한 줄에 들어가야 한다.
     ★띠도 이 앱의 목소리로 말한다: 작은 이름표(mono)와 값. 지갑 칩·영수증이 쓰는
       그 어법이다. 종이 흉내를 내지는 않는다 — 이건 문서가 아니라 **상태**다. */
    const s = Outbox.summary();
    const rest = s.n > 1 ? ` 외 ${s.n - 1}건` : '';
    el.innerHTML = `<span class="ob-l">못 보냄</span>`
      + `<span class="ob-w">${esc(s.what)}${rest}</span>`
      + `<button class="btn ghost sm" type="button" id="obox-send"${navigator.onLine ? '' : ' disabled'}>`
      + `${navigator.onLine ? '지금 보내기' : '연결되면 보냅니다'}</button>`;
    /* ★★높이를 **잰다**(2026-09-10). 판의 아래 여백은 24px 그대로여서 띠(43px)가
       마지막 줄을 13px 잘라먹고 있었다(실측) — css 에 값을 박으면 글자 크기가
       바뀔 때마다 또 어긋난다. 머리말 높이(--h-top)와 같은 수를 쓴다.
     ⚠ ＋ 를 올리던 `+62px` 도 이 값으로 바꿨다. 두 곳이 같은 것을 따로 셈하면
       언젠가 갈린다 — 지도 위의 띠 셋에서 이미 겪었다(placeTabs 주석). */
    shellSet('--h-obox', el);
    if (justOnline) sendOutbox();
  }
  async function sendOutbox() {
    if (!navigator.onLine || !Outbox.count()) return;
    const r = await Outbox.flush();
    if (r.dropped.length) {
      alert(['서버가 거절해서 버린 변경이 있습니다:', ...r.dropped.map(d => d.why)].join('\n'));
    }
    if (r.sent && tripId) { const t = trips.find(x => x.id === tripId); if (t) Plan.open(t); }
  }
  Outbox.onChange(drawObox);
  drawObox(Outbox.count());
  $('obox').addEventListener('click', e => { if (e.target.id === 'obox-send') sendOutbox(); });
  /* ★online 을 여기서 또 듣지 않는다. outbox.js 가 이미 듣고 onChange 로 알려 준다 —
     둘 다 들으면 flush 가 두 번 돌아 같은 줄이 두 개 생긴다(2026-09-01 에 겪었다). */

  /* 다른 모듈이 데이터를 바꿨다고 알려 오면 다시 그린다 —
     모듈끼리 서로를 부르지 않게 이벤트 한 겹을 둔다. */
  document.addEventListener('items:changed', () => {
    const t = trips.find(x => x.id === tripId);
    if (!t) return;
    // ★open() 이 아니라 refresh() 다 — open 은 같은 여행이면 다시 받지 않는다
    Plan.refresh().then(() => {
      if (tab === 'cost') Cost.open(t, Plan.rows(), true);
      if (tab === 'map') Maps.open(t, Plan.rows());
    });
  });
  /* ── 동행자가 고친 것 ────────────────────────────────────────────────
     ★★한 박자 묶는다(500ms). 한 번의 저장이 변경 알림 여럿으로 쪼개져 오는 일이 흔하고
       (장소 줄 하나에 결제 줄 둘), 그때마다 받으면 왕복이 그만큼 는다.
     ★내가 쓴 것도 되돌아온다. 걸러 내지 않는다 — 누가 썼는지로 가르려면 행을 들여다봐야
       하고, 그러느니 한 번 더 받는 편이 싸고 틀릴 일이 없다(이미 내 화면에 있는 값이다).
     ★끌고 있는 동안에는 미룬다 — 손가락 밑에서 목록이 다시 그려지면 잡고 있던 줄이
       사라진다. 놓으면 그때 그린다. */
  let rt = 0;
  function onRemote() {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (Plan.busy()) { onRemote(); return; }
      document.dispatchEvent(new CustomEvent('items:changed'));
    }, 500);
  }
  /* 지금 열어 둔 여행만 듣는다. render 가 자주 불리므로 바뀐 때만 갈아 끼운다. */
  let watched;
  function syncWatch() {
    if (watched === tripId) return;
    watched = tripId;
    if (tripId) DB.watch(tripId, onRemote); else DB.unwatch();
  }

  document.addEventListener('trip:changed', async () => { trips = await DB.trips.list(); render(); });
  document.addEventListener('trip:deleted', async () => {
    /* 사본도 같이 지운다 — 다시 볼 일이 없는데 자리를 잡고 있다.
       ⚠ go() 앞이라야 한다. 그 뒤로는 tripId 가 null 이라 무엇을 지울지 알 수 없다. */
    Outbox.cacheDrop(tripId);
    trips = await DB.trips.list();
    go(null, 'plan', true);
  });

  addEventListener('popstate', () => { const u = readUrl(); go(u.tripId, u.tab, false); });
  DB.onError(showGate);
  DB.onAuth(refresh);

  /* 서비스워커 — 껍데기를 미리 받아 둬서 끊긴 곳에서도 앱이 열린다.
     ★첫 페인트를 막지 않도록 load 뒤에 등록한다. 실패해도 앱은 그대로 돈다. */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  /* 아래 탭의 그림 — 한 번만 넣는다(탭 바는 다시 그리지 않는다).
     그림은 U.ICON 에 산다: 정거장 줄의 여섯과 같은 규격이라 한 자리에 모아 둔다. */
  document.querySelectorAll('#tabs button').forEach(b =>
    b.insertAdjacentHTML('afterbegin', U.icon('tab-' + b.dataset.tab)));

  (async function boot() {
    await DB.initAuth();
    /* OAuth 로 돌아오면 주소에 code·state 가 붙어 있다. 세션을 잡은 뒤 지운다.
       돌아오는 자리는 늘 루트이므로(db.js 의 signIn 참고) 가려던 경로는 여기서 되돌린다. */
    if (location.search.includes('code=') || location.hash.includes('access_token')) {
      let to = '/';
      try {
        const b = sessionStorage.getItem('back1');
        if (b) { to = b; sessionStorage.removeItem('back1'); }
      } catch (e) { /* 시크릿 모드 등에서 막히면 루트로 */ }
      /* ★앱이 아는 길은 '/' 와 '/t/…' 뿐이다. /themore 처럼 **다른 페이지**에서
         로그인을 눌렀으면 주소만 바꿔선 안 된다 — 지금 떠 있는 것은 index.html 이라
         여행 목록이 /themore 주소로 그려진다. 그럴 때는 진짜로 그리로 보낸다. */
      if (to !== '/' && !/^\/t\//.test(to)) { location.replace(to); return; }
      history.replaceState(null, '', to);
    }
    const u = readUrl();
    tripId = u.tripId; tab = u.tab;

    /* 초대 링크 — /?join=<코드>. 로그인 뒤에 처리해야 하므로 여기서 본다.
       ★코드는 주소에서 **바로 지운다.** 남겨 두면 새로고침할 때마다 다시 참여를 시도하고,
         공유·즐겨찾기로도 새어 나간다. */
    const code = new URLSearchParams(location.search).get('join');
    if (code) {
      history.replaceState(null, '', '/');
      if (DB.mode() === 'cloud') {
        try {
          const id = await DB.join(code);
          trips = await DB.trips.list();
          go(id, 'plan', true);
          return;
        } catch (e) { showGate(e.message); return; }
      }
      /* 아직 로그인 전이면 코드를 들고 있다가 로그인 뒤에 쓴다 */
      try { sessionStorage.setItem('join1', code); } catch (e) {}
    }
    refresh();
  })();
})();
