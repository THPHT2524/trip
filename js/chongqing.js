/* chongqing.js — 충칭 2박3일 일정표(/chongqing)의 지도와 중문명 복사.
   ─────────────────────────────────────────────────────────────────────────
   ★이 페이지는 **한 번 쓰는 일정표**다. 앱(index.html)과 아무것도 공유하지 않고
     supabase 도 db.js 도 안 싣는다 — 로그인도 저장도 없다. 지도 하나와 복사 하나다.
   ★★받은 원본은 Leaflet + OpenStreetMap 타일이었다. 갈아 끼운 것은 취향이 아니라
     **CSP** 다: 이 사이트는 script-src 'self' 라 unpkg 의 스크립트도 인라인 <script> 도
     안 돈다. 라이브러리를 하나 더 들이고 타일 주소를 허용 목록에 뚫느니, 저장소가
     이미 싣고 있는 MapLibre + MapTiler 를 쓰는 편이 자취가 적다(앱의 지도 탭과 같다).
   ⚠ **로컬에서는 지도가 안 뜬다.** MapTiler 키가 thpht-trip.vercel.app 출처로 묶여
     있어서다(js/map-config.js 주석 참고). 배포본에서 확인할 것. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  /* ── 중문명 복사 ─────────────────────────────────────────────────────
     고덕지도·디디 검색창에 붙여넣거나 기사에게 보여 주려고 있다. 원본 그대로다. */

  /* ★누르는 것이라고 **기계에게도 말한다**(2026-12-19 감사). 전까지는 평범한 <span> 에
     클릭 핸들러만 걸려 있어서, 키보드로는 84곳 어디에도 닿을 수 없었고 읽어 주는
     기계에는 그냥 글자였다. 마크업 84군데에 같은 속성을 베껴 쓰는 대신 여기서 단다 —
     이 문서는 손으로 쓰는 글이라 속성이 늘어나면 글이 안 읽힌다. */
  document.querySelectorAll('.zh').forEach(function (el) {
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    if (!el.title) el.title = '눌러서 복사';
  });
  /* ★체크표에 이름을 단다. <input type="checkbox"> 가 <label> 없이 서 있어서 읽어 주는
     기계에는 열두 칸이 전부 이름 없는 '체크박스' 였다. 바로 옆 <b> 가 그 줄의 이름이다. */
  document.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
    if (cb.getAttribute('aria-label') || cb.labels && cb.labels.length) return;
    var b = cb.parentNode && cb.parentNode.querySelector('b');
    if (b) cb.setAttribute('aria-label', b.textContent.trim());
  });
  /* 스페이스·엔터도 누름이다 — role=button 을 달았으면 그 약속을 지켜야 한다 */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target && e.target.closest && e.target.closest('.zh');
    if (!t) return;
    e.preventDefault();
    t.click();
  });

  document.addEventListener('click', function (e) {
    var el = e.target.closest('.zh');
    if (!el) return;
    var t = el.textContent.trim();
    var done = function () {
      var b = $('toast');
      b.textContent = '복사됨: ' + t + '  → 고덕지도에 붙여넣기';
      b.style.opacity = 1;
      setTimeout(function () { b.style.opacity = 0; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, done);
    } else {
      var ta = document.createElement('textarea');
      ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (_) { /* 안 되면 토스트만 */ }
      ta.remove(); done();
    }
  });

  /* ── 먹을 것 탭 ──────────────────────────────────────────────────────
     가게가 스물몇 곳이라 한 줄로 늘어놓으면 '훠궈 어디였지' 를 스크롤로 찾게 된다.
     지도의 날짜 바와 같은 알약을 쓰되 셀렉터는 .fbar 로 나눈다 — 아래 지도 코드가
     '.mapbar button' 을 통째로 집어 가기 때문이다.
     role="tab" 을 안 쓴 것은 일부러다: 그걸 달면 좌우 화살표 이동까지 기대되는데,
     여기서 필요한 것은 '지금 어느 쪽이 켜졌나' 뿐이라 지도 바와 같은 aria-pressed 로
     맞춘다 — 한 페이지에서 같아 보이는 두 줄이 다르게 동작할 이유가 없다. */
  var fbtn = [].slice.call(document.querySelectorAll('.fbar button'));
  var fpan = [].slice.call(document.querySelectorAll('.fpanel'));
  fbtn.forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.dataset.food;
      fbtn.forEach(function (x) {
        var on = x.dataset.food === k;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', String(on));
      });
      fpan.forEach(function (p) { p.hidden = p.dataset.food !== k; });
    });
  });

  /* ── 동선 ─────────────────────────────────────────────────────────────
     ★★좌표가 **[경도, 위도]** 다. Leaflet 은 [위도, 경도] 였으므로 원본에서 뒤집었다 —
       뒤집는 것을 잊으면 핀이 전부 인도양 한가운데에 선다(조용히 틀린다).
     ★opt = 둘 중 하나 고르는 곳, far = 공항. 둘 다 **동선 선과 화면 맞춤에서 뺀다** —
       츠치커우와 공항은 시내에서 멀어서, 넣으면 시내 핀들이 한 점으로 뭉친다. */
  var C = { sat: '#ff7a45', sun: '#5aa9ff', mon: '#5fd08a' };
  var H = [106.5772, 29.5642];              // 홀리데이 리버뷰 호텔
  var P = {
    sat: [
      { n: '1', t: '13:30', name: '홀리데이 리버뷰 호텔', cn: '假日江景酒店(解放碑洪崖洞店) · 沧白路73号 · 짐 맡기기 (체크인 15:00)', ll: H, hotel: 1 },
      /* 가게 자체는 OSM 에 없다 — **골목**의 좌표다(八一路好吃街, 2026-12-04 조회).
         없는 핀을 지어내느니 '그 골목' 이라고 적고 골목에 찍는다. */
      { n: '2', t: '13:45', name: '점심 — 하오요우라이 싼라펀', cn: '好又来酸辣粉 · 八一路好吃街 골목 안', ll: [106.57407, 29.55892] },
      { n: '3', t: '14:30', name: '대한민국 임시정부청사', cn: '大韩民国临时政府旧址 · 16:30 입장 마감', ll: [106.56582, 29.55860] },
      { n: '4', t: '15:30', name: '산성보도 · 산청샹 (영사항에서 내리막)', cn: '山城步道 · 山城巷 · 领事巷 · 디디는 佳实养老院', ll: [106.56247, 29.55561] },
      { n: '5', t: '16:00', name: '십팔제', cn: '十八梯 · 등등면 소면', ll: [106.56896, 29.55413] },
      { n: '6', t: '16:40', name: '해방비', cn: '解放碑', ll: [106.57337, 29.56011] },
      { n: '7', t: '17:10', name: '페이제 훠궈 (홍야동점)', cn: '珮姐老火锅 洪崖洞店', ll: [106.57713, 29.56528] },
      { n: '8', t: '18:15', name: '천시문대교 (홍야동 뷰 스팟)', cn: '千厮门大桥 · 홍야동 쪽에서 먼저 올라가 보기', ll: [106.57560, 29.56720] },
      { n: '9', t: '18:30', name: '홍야동 점등', cn: '洪崖洞 · 2026.10.17부터 18:30~23:00', ll: [106.57534, 29.56507] },
      { n: '10', t: '20:00', name: '양강 야경 유람선 (부두 근사치)', cn: '两江游 · 홍야동 지하 1층 부두, 19:40까지 내려갈 것', ll: [106.57760, 29.56640] },
    ],
    sun: [
      { n: '1', t: '08:00', name: '리쯔바역', cn: '李子坝站 · 1번 출구 관경대', ll: [106.53392, 29.55566] },
      { n: '2', t: '11:00', name: 'TESTBED2 (어링얼창)', cn: '鹅岭二厂 · 안개가 걷히는 11시 이후', ll: [106.53685, 29.55376] },
      { n: '3', t: '13:00', name: '(선택) 츠치커우 고진', cn: '磁器口', ll: [106.44244, 29.57930], opt: 1 },
      { n: '4', t: '15:00', name: '백상거', cn: '白象居 · 산스지 카페', ll: [106.58135, 29.55853] },
      { n: '5', t: '15:30', name: '장강삭도 북역 → 남역', cn: '长江索道(新华路站) · 줄 서기 시작 · 대기 40분 넘으면 포기', ll: [106.58444, 29.55804], cable: [106.58976, 29.55550] },
      { n: '6', t: '17:30', name: '하호리 · 용문호 · 남빈로', cn: '下浩里 · 龙门浩老街 · 钟楼广场 · 长嘉汇', ll: [106.59140, 29.55960] },
      { n: '7', t: '19:00', name: '남산 일과수 야경', cn: '南山一棵树观景台 · 2번 게이트', ll: [106.59883, 29.54795] },
    ],
    mon: [
      { n: '1', t: '08:00', name: '체크아웃 · 짐 맡기기', cn: '假日江景酒店(解放碑洪崖洞店)', ll: H, hotel: 1 },
      /* The Ring 은 시내에서 북으로 10km 다 — 지도에서 혼자 멀리 선다. 그래도 far 로
         빼지 않는다: 월요일 오전을 통째로 여기 쓰기로 했으니 **그날의 동선 자체**다
         (far 는 공항처럼 일정이 아니라 떠나는 자리에만 붙인다). 좌표는 OSM 의
         光环购物中心 노드다(shop=mall, 2026-12-04 조회). */
      { n: '2', t: '10:00', name: 'The Ring 광환구물공원', cn: '光环购物公园 · 渝北区湖彩路118号 · 지하철 5호선 重光站 직결', ll: [106.52597, 29.65307], wide: 1 },
      { n: '2′', t: '11:30', name: '(대안) 쓰촨미술학원 낙서거리', cn: '黄桷坪涂鸦街', ll: [106.53299, 29.49898], opt: 1 },
      { n: '2″', t: '11:30', name: '(대안) 래플스 전망대', cn: '来福士探索港 · 120~198위안', ll: [106.58313, 29.56756], opt: 1 },
      { n: '3', t: '13:30', name: '짐 찾기', cn: '假日江景酒店(解放碑洪崖洞店)', ll: [106.57735, 29.56425], hotel: 1 },
      { n: '✈', t: '14:15', name: '충칭 장베이 공항 → 17:15 출발', cn: '重庆江北国际机场 · 15:15까지 도착', ll: [106.65179, 29.70957], far: 1 },
    ],
  };
  var DAYS = ['sat', 'sun', 'mon'];
  var CABLE_S = [106.58976, 29.55550];      // 장강삭도 남역

  var note = function (msg) { $('map').innerHTML = '<div style="padding:20px;color:#9aa3b2">' + msg + '</div>'; };
  var MT = (typeof MAPTILER_KEY === 'string' && MAPTILER_KEY) ? MAPTILER_KEY : '';
  if (!MT) { note('지도 키가 없습니다 — js/map-config.js 를 확인하세요.'); return; }
  if (typeof maplibregl === 'undefined') { note('지도를 불러오지 못했어요. 인터넷 연결을 확인하세요.'); return; }

  var map;
  try {
    /* 워커를 **파일로** 준다 — csp 전용 빌드라 blob: 을 열 필요가 없다(app 과 같다). */
    maplibregl.setWorkerUrl('/js/vendor/maplibre-gl-csp-worker-5.24.0.js');
    map = new maplibregl.Map({
      container: 'map',
      /* 어두운 페이지라 어두운 스타일. streets 를 고른 것은 **골목과 지명이 필요**해서다
         — 이 지도를 보는 이유가 '어디서 어디로 걷나' 라서 dataviz 로는 모자란다. */
      style: 'https://api.maptiler.com/maps/streets-v2-dark/style.json?key=' + MT,
      center: [106.5772, 29.5642], zoom: 12,
      attributionControl: false,
      scrollZoom: false,                    // 긴 페이지 안이다 — 굴리면 페이지가 내려가야 한다
      dragRotate: false, touchPitch: false, // 2D 로 족하다
      /* CJK 는 서버 글리프를 안 받고 브라우저 글꼴로 그린다(전부 받으면 수십 MB). */
      localIdeographFontFamily: "'PingFang SC','Microsoft YaHei','Noto Sans SC','Apple SD Gothic Neo','Noto Sans KR',sans-serif",
    });
  } catch (e) {
    note('이 브라우저에서 지도를 열지 못했습니다 (WebGL 미지원).');
    return;
  }
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  /* 저작자 표시는 못 지운다 — MapTiler 약관과 OSM 의 ODbL 이 둘 다 요구한다. */
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  /* 키가 막히거나 한도를 넘기면 타일이 **조용히** 안 온다 — 빈 판만 남으면 왜인지 알 길이
     없다. 로컬에서 여는 경우가 늘 그렇다(키가 배포 주소로 묶여 있다). 한 번만 적는다. */
  var told = false;
  map.on('error', function () {
    if (told) return;
    told = true;
    $('map').insertAdjacentHTML('beforeend',
      '<div style="position:absolute;left:12px;bottom:12px;right:12px;padding:8px 10px;'
      + 'background:rgba(15,17,21,.9);border:1px solid #2a2f3a;border-radius:8px;'
      + 'color:#9aa3b2;font-size:12.5px">지도 타일을 못 받았어요 — 배포 주소(thpht-trip.vercel.app)'
      + '에서만 열립니다.</div>');
  });

  /* ── 핀 ───────────────────────────────────────────────────────────────
     DOM 마커다. 스타일을 갈아도 안 날아가고, 원본의 .pin css 를 그대로 쓴다. */
  var markers = {};
  DAYS.forEach(function (d) {
    markers[d] = P[d].map(function (p) {
      var el = document.createElement('div');
      el.className = 'pin' + (p.opt ? ' opt' : '') + (p.hotel ? ' hotel' : '');
      el.style.background = p.hotel ? '#fff' : C[d];
      el.textContent = p.hotel ? '🏨' : p.n;
      var pop = new maplibregl.Popup({ offset: 16, maxWidth: '260px' })
        .setHTML('<b>' + p.t + ' · ' + p.name + '</b><br>' + p.cn);
      return new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(p.ll).setPopup(pop).addTo(map);
    });
  });

  /* ── 선 ───────────────────────────────────────────────────────────────
     ★스타일이 준비된 뒤에 얹는다. `map.isStyleLoaded()` 는 쓰지 않는다 — MapTiler
       스타일에 영원히 로드되지 않는 소스가 하나 있어서 늘 false 다(js/map.js 주석). */
  /* ★★`core` 를 주면 **멀리 떨어진 곳을 뺀다**(p.wide). '전체' 로 화면을 맞출 때만
       쓴다 — The Ring 하나가 시내에서 북으로 10km 라, 그것까지 담으려고 축소하면
       사흘치 핀이 전부 아래 구석에 뭉쳐 '전체' 가 못 쓰게 된다(2026-12-04 배포본에서
       그렇게 됐다). 동선 **선**에는 그대로 넣는다 — 월요일 오전을 거기서 쓰니까
       그날의 길이 맞고, 선이 화면 밖으로 뻗는 모습이 '북쪽 어딘가로 간다' 를 말한다.
     ★far(공항)와 다르다. far 는 일정이 아니라 떠나는 자리라 선에도 안 넣는다. */
  function lineOf(d, core) {
    var out = [];
    P[d].forEach(function (p) {
      if (!p.opt && !p.far && !(core && p.wide)) out.push(p.ll);
      if (p.cable) out.push(p.cable);       // 케이블카는 동선의 한 구간이기도 하다
    });
    return out;
  }
  map.on('style.load', function () {
    DAYS.forEach(function (d) {
      map.addSource('r-' + d, {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'LineString', coordinates: lineOf(d) } },
      });
      map.addLayer({
        id: 'r-' + d, type: 'line', source: 'r-' + d,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C[d], 'line-width': 3, 'line-opacity': 0.8 },
      });
    });
    /* 장강삭도는 걷는 길이 아니라 **강 위를 건너는 것**이라 따로 긋는다(노란 점선). */
    map.addSource('cable', {
      type: 'geojson',
      data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [[106.58444, 29.55804], CABLE_S] } },
    });
    map.addLayer({
      id: 'cable', type: 'line', source: 'cable',
      paint: { 'line-color': '#ffd36a', 'line-width': 4, 'line-dasharray': [1.5, 1.5] },
    });
    show(cur);                              // 스타일이 늦게 오면 여기서 처음 맞춘다
  });
  /* 남역은 핀이 아니라 **작은 점**이다 — 일정 번호를 가진 곳이 아니라 내리는 자리다. */
  var sEl = document.createElement('div');
  sEl.style.cssText = 'width:12px;height:12px;border-radius:50%;background:#ffd36a;border:2px solid #0f1115';
  var sMark = new maplibregl.Marker({ element: sEl, anchor: 'center' }).setLngLat(CABLE_S)
    .setPopup(new maplibregl.Popup({ offset: 10 }).setHTML('장강삭도 남역 (长江索道南站)')).addTo(map);

  /* ── 날짜 고르기 ──────────────────────────────────────────────────────
     '전체' 는 시내만 담고, '공항·외곽 포함' 이 츠치커우와 공항까지 넣어 줌을 뺀다. */
  var cur = 'all';
  function show(day) {
    cur = day;
    DAYS.forEach(function (d) {
      var on = (day === 'all' || day === 'wide' || day === d);
      markers[d].forEach(function (m) { m.getElement().style.display = on ? '' : 'none'; });
      if (map.getLayer('r-' + d)) map.setLayoutProperty('r-' + d, 'visibility', on ? 'visible' : 'none');
    });
    var sunOn = (day === 'all' || day === 'wide' || day === 'sun');
    sMark.getElement().style.display = sunOn ? '' : 'none';
    if (map.getLayer('cable')) map.setLayoutProperty('cable', 'visibility', sunOn ? 'visible' : 'none');

    var pts = [];
    if (day === 'wide') DAYS.forEach(function (d) { P[d].forEach(function (p) { pts.push(p.ll); }); });
    else if (day === 'all') DAYS.forEach(function (d) { pts = pts.concat(lineOf(d, true)); });
    else pts = lineOf(day);
    var b = new maplibregl.LngLatBounds();
    pts.forEach(function (ll) { b.extend(ll); });
    if (!b.isEmpty()) map.fitBounds(b, { padding: 40, maxZoom: 15, duration: 400 });

    [].forEach.call(document.querySelectorAll('.mapbar button'), function (x) {
      x.classList.toggle('on', x.dataset.day === day);
      x.setAttribute('aria-pressed', String(x.dataset.day === day));
    });
  }
  [].forEach.call(document.querySelectorAll('.mapbar button'), function (btn) {
    btn.addEventListener('click', function () { show(btn.dataset.day); });
  });
  show('all');
})();
