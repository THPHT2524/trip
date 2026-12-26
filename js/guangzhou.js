/* guangzhou.js — 광저우 3박4일 동선 지도 + 고덕 앱 열기.
   ─────────────────────────────────────────────────────────────────────────
   ★이 파일은 js/chongqing.js 의 동생이다. 지도 스택(MapLibre + MapTiler)·핀·
     동선 선·날짜 고르기는 거기서 그대로 가져왔다 — 두 문서가 같은 손놀림으로
     읽히는 편이 낫고, 고칠 일이 생기면 둘을 같이 고친다.
   ★다른 점은 둘이다: ①이 문서는 밝은 테마라 지도 스타일을 테마에 맞춘다
     ②고덕 앱을 **좌표로** 연다(아래 GCJ-02 주석). */
(function () {
  var $ = function (id) { return document.getElementById(id); };

  /* ── 좌표계 ───────────────────────────────────────────────────────────
     ★★여기 적힌 좌표는 전부 **WGS-84**다(OSM 에서 받았다, 2026-12-24 조회).
       지도 타일도 WGS-84 라 그대로 그리면 맞다.
     ⚠ 그런데 **고덕은 GCJ-02** 다. 같은 수를 고덕에 그대로 주면 핀이 400~600m
       밀린다 — 조용히 틀려서 '길 건너편이네' 하고 넘어가게 된다.
       고덕 URI 에 dev=1(=WGS 를 알아서 변환) 이 있다고들 하는데, 찾아본 글마다
       0/1 의 뜻이 엇갈렸다. 남의 해석에 기대지 않고 **여기서 변환해서 dev=0**
       (이미 고덕 좌표다)로 준다. 틀릴 자리를 하나 줄인다. */
  var PI = 3.1415926535897932384626, A = 6378245.0, EE = 0.00669342162296594323;
  function tLat(x, y) {
    var r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    r += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
    r += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3;
    r += (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
    return r;
  }
  function tLon(x, y) {
    var r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    r += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
    r += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3;
    r += (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
    return r;
  }
  /* 중국 밖이면 변환하지 않는다 — GCJ-02 는 중국 경내에만 적용된다.
     ⚠ 이 네모는 **성기다**. 표준 알고리즘이 쓰는 대략적 경계라 한국·일본 서쪽이
       안에 들어온다(서울을 넣으면 600m 옮겨 준다). 이 파일의 좌표는 전부 광저우라
       문제가 없지만, 인천 같은 한국 좌표를 여기 넣을 일이 생기면 그때는 변환을
       타지 않게 따로 빼야 한다. */
  function outOfChina(lon, lat) { return !(lon > 73.66 && lon < 135.05 && lat > 3.86 && lat < 53.55); }
  function wgs2gcj(lon, lat) {
    if (outOfChina(lon, lat)) return [lon, lat];
    var dLat = tLat(lon - 105.0, lat - 35.0), dLon = tLon(lon - 105.0, lat - 35.0);
    var rLat = lat / 180.0 * PI, m = Math.sin(rLat);
    m = 1 - EE * m * m;
    var sq = Math.sqrt(m);
    dLat = (dLat * 180.0) / ((A * (1 - EE)) / (m * sq) * PI);
    dLon = (dLon * 180.0) / (A / sq * Math.cos(rLat) * PI);
    return [lon + dLon, lat + dLat];
  }

  /* ── 고덕 열기 ────────────────────────────────────────────────────────
     ★★원래 이 문서의 '지도' 단추는 uri.amap.com/search?keyword=… 였는데 **앱이
       안 열렸다**. 두 가지가 겹쳤다: ①그 주소에 callnative 가 없어 웹페이지만
       떴고 ②keyword 검색이라 같은 이름이 여럿이면 엉뚱한 곳을 집었다.
     ★그래서 순서를 이렇게 둔다:
         1) 앱 스킴을 먼저 쏜다(iosamap:// · androidamap://) — 설치돼 있으면 바로 연다
         2) 1.2초 뒤에도 이 페이지가 살아 있으면 못 연 것이다 → uri.amap.com/marker
            (callnative=1 을 달아 두면 고덕 웹이 한 번 더 앱을 부른다)
       떠난 탭은 pagehide 가 뜨므로 그때 폴백을 취소한다 — 돌아왔을 때 웹이
       덧열리는 꼴을 막는다.
     ⚠ 위챗·알리페이 안의 브라우저는 커스텀 스킴을 막는다. 그 경우 1.2초 뒤
       웹으로 떨어지는데, 그게 이 구조에서 할 수 있는 최선이다. 중문명을 길게
       눌러 복사하는 길은 그대로 남아 있다(아래 .z 복사). */
  var UA = navigator.userAgent || '';
  var IOS = /iPad|iPhone|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  var AND = /Android/.test(UA);
  function amapOpen(name, ll) {
    var q = encodeURIComponent(name || '');
    var web, app = '';
    if (ll) {
      var g = wgs2gcj(ll[0], ll[1]);          // ★WGS→GCJ. 이 줄을 빼면 수백 m 밀린다
      var lon = g[0].toFixed(6), lat = g[1].toFixed(6);
      /* dev=0 = '넘기는 좌표가 이미 고덕 것' — 위에서 변환했으므로 0 이 맞다 */
      if (IOS) app = 'iosamap://viewMap?sourceApplication=trip&poiname=' + q + '&lat=' + lat + '&lon=' + lon + '&dev=0';
      else if (AND) app = 'androidamap://viewMap?sourceApplication=trip&poiname=' + q + '&lat=' + lat + '&lon=' + lon + '&dev=0';
      web = 'https://uri.amap.com/marker?position=' + lon + ',' + lat
          + '&name=' + q + '&src=trip&coordinate=gaode&callnative=1';
    } else {
      /* 좌표를 모르는 자리(식당 후보 등)는 이름으로 찾는다 — 도시를 붙여 범위를 좁힌다 */
      if (IOS) app = 'iosamap://poi?sourceApplication=trip&keywords=' + q;
      else if (AND) app = 'androidamap://poi?sourceApplication=trip&keywords=' + q;
      web = 'https://uri.amap.com/search?keyword=' + q + '&city=' + encodeURIComponent('广州') + '&callnative=1';
    }
    if (!app) { location.href = web; return; }         // 데스크톱이면 웹으로 바로
    var done = false;
    var off = function () { done = true; };
    addEventListener('pagehide', off, { once: true });
    addEventListener('blur', off, { once: true });
    setTimeout(function () {
      removeEventListener('pagehide', off); removeEventListener('blur', off);
      if (!done && !document.hidden) location.href = web;
    }, 1200);
    location.href = app;
  }

  /* 문서의 '지도' 링크를 통째로 가로챈다 — 마크업 40여 군데를 베껴 고치지 않는다.
     좌표를 아는 곳은 같은 줄의 중문명(.z)으로 찾아 좌표로 연다. */
  var BYZH = {};
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.zh a[href*="amap.com"]');
    if (!a) return;
    e.preventDefault();
    var box = a.closest('.zh');
    var z = box && box.querySelector('.z');
    var name = z ? z.textContent.trim() : '';
    amapOpen(name, BYZH[name] || null);
  });

  /* ── 중문명 복사 ──────────────────────────────────────────────────────
     ★문서는 '중문명을 복사해 디디에 붙여넣으라' 고 안내하는데 **복사하는 코드가
       없었다**. user-select:all 에 기대어 길게 눌러 고르게 둔 것인데, iOS 에서는
       선택 손잡이가 먼저 떠서 두세 번 더듬게 된다. 한 번 눌러 복사되게 한다.
     ★clipboard API 는 https 와 localhost 에서만 산다. 막히면 옛 방식(execCommand)
       으로 내려가고, 그것마저 안 되면 **글자를 골라 둔다** — 길게 눌러 복사하던
       원래 길이 그대로 남으므로 막다른 곳이 없다. */
  function flash(el) {
    el.classList.add('copied');
    setTimeout(function () { el.classList.remove('copied'); }, 1300);
  }
  function selectText(el) {
    try {
      var r = document.createRange(); r.selectNodeContents(el);
      var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    } catch (e) { /* 고르는 것조차 막히면 그냥 둔다 */ }
  }
  function copyZh(el) {
    var t = el.textContent.replace(/\s*복사됨\s*$/, '').trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { flash(el); }, function () { selectText(el); });
      return;
    }
    selectText(el);
    try { if (document.execCommand('copy')) flash(el); } catch (e) { /* 선택은 남는다 */ }
  }
  document.addEventListener('click', function (e) {
    var z = e.target.closest && e.target.closest('.z');
    if (z && !z.closest('.legend')) copyZh(z);   // 범례의 견본은 누르는 것이 아니다
  });
  /* 눌러서 쓰는 것이면 키보드로도 닿아야 한다 — 마크업 70여 곳을 베껴 고치지 않고
     여기서 한 번에 입힌다(충칭에서 쓴 방법과 같다). */
  [].forEach.call(document.querySelectorAll('.zh .z, .opts .z'), function (z) {
    z.setAttribute('role', 'button');
    z.setAttribute('tabindex', '0');
    z.setAttribute('title', '눌러서 복사');
    z.addEventListener('keydown', function (ev) {
      if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); copyZh(z); }
    });
  });

  /* ── 동선 ─────────────────────────────────────────────────────────────
     ★★좌표는 **[경도, 위도]** 다(MapLibre 순서). 뒤집으면 핀이 전부 인도양에 선다.
     ★far = 공항. 동선 선과 '전체' 화면 맞춤에서 뺀다 — 바이윈공항은 시내에서
       북으로 30km 라, 넣으면 시내 핀이 한 점으로 뭉친다(충칭에서 그렇게 됐었다).
     ★opt = 둘 중 고르는 곳. 선에서 뺀다.
     ★자리가 **대신 찍힌 핀**이 넷 있다 — 일요일 1번·5번, 토요일 9번·11번, 그리고
       일요일 3번. 전부 cn 에 '핀은 어디다' 를 적어 두었다. 지어낸 좌표는 없다. */
  /* 날짜 색은 이 문서의 세계에서 가져왔다 — 홍면화(광저우 시화)의 주홍, 월극 의상의
     자주, 주강의 물빛, 공원의 초록. 단추의 점과 핀이 같은 색이라 '이 색이 그날' 이
     설명 없이 읽힌다.
     ★밝은 지도와 어두운 지도에서 쓰는 색이 다르다 — 어두운 타일 위에 진한 색을
       올리면 핀이 바탕에 먹힌다. 밝은 쪽은 진하게, 어두운 쪽은 밝게 간다. */
  var DARK = matchMedia('(prefers-color-scheme: dark)').matches;
  var C = DARK
    ? { fri: '#ff8a5c', sat: '#cf90e4', sun: '#4cc5f0', mon: '#6fd4a2' }
    : { fri: '#e8542f', sat: '#9b4f96', sun: '#0d8ab5', mon: '#1f8a5b' };
  var PINK = DARK ? '#17132a' : '#fff';     // 핀 글자 — 바탕색의 반대쪽
  /* 먹을 곳 점은 날짜에 매이지 않는다. 네 날 어느 색과도 겹치지 않는 한 가지
     색으로, 어느 날을 보고 있든 늘 같은 자리에 떠 있다 — '오늘 가는 곳' 이
     아니라 '근처에 오면 들를 만한 곳' 이라는 뜻이다. */
  var EATC = DARK ? '#e8c468' : '#b8860b';
  var AIR = [113.30181, 23.39824];            // 바이윈공항 T2
  var P = {
    fri: [
      { n: '✈', t: '00:05', name: '바이윈공항 T2 도착', cn: '广州白云国际机场T2 · 입국 심사 30분 · 호텔이 픽업', ll: AIR, zh: '广州白云国际机场T2', far: 1 },
      /* 첫날 밤만 묵는 공항 근처 호텔. 고덕이 준 값은 GCJ-02 라 620m 밀려
         WGS-84 로 바꿔 넣었다 — 공항에서 직선 5.4km 로 자료의 도로거리
         6.1km 와 맞는다. 공항과 같이 far 다: 북으로 20km 넘게 떨어져 있어
         화면 맞춤에 넣으면 정작 걸어 다닐 시내가 한 점으로 뭉친다. */
      { n: '숙', t: '01:30', name: '시티 홀리데이 호텔', cn: '广州城市假期酒店 人和地铁站店 · 西城路8号 人和商业中心 C1栋', ll: [113.288652, 23.344458], zh: '广州城市假期酒店(白云国际机场人和地铁站店)', far: 1 },
      { n: '숙', t: '14:40', name: '숙소 · 漫点 Moodlink', cn: '天河路375号 龙德大厦 A座 · 石牌桥역 D출구 앞 · 태고회 230m · 정자광장 300m · 톈허청 370m', ll: [113.3267, 23.1348], zh: '广州天河路375号龙德大厦', far: 1 },
      /* 톈허청에서 307m, 톈허체육센터 지하다. 안의 레트로 거리 구역이
         '파티 문화창의원' 으로 들은 실내 트램 사진과 맞아 보인다.
         25일 오후에 실제로 들렀다 — 선택을 떼고 선에 넣는다. */
      /* 숙소에서 걸어서 5분. 좌표는 OSM 의 太古汇(天河路383号) —
         고덕에서 베끼면 GCJ-02 라 밀린다. 숙소와 239m 로, 적어 둔 230m 와 맞다. */
      { n: '1', t: '15:29', name: '점심 · 금패도도거', cn: '金牌陶陶居 · 태고회 M52 · 광둥 딤섬', ll: [113.32712, 23.13692], zh: '太古汇' },
      { n: '2', t: '', name: '정자광장', cn: '正佳广场 · Grandview Mall · 숙소에서 300m · 지나가며 봤다 · 극지해양세계는 선택', ll: [113.32071, 23.13467], zh: '正佳极地海洋世界', opt: 1 },
      { n: '3', t: '16:20', name: '톈허체육센터 일대', cn: '天河体育中心(지상 광장) · 时尚天河(지하 상가) · 体育西路(환승역 번화가) — 셋이 한 자리다', ll: [113.31947, 23.13692], zh: '时尚天河' },
      { n: '4', t: '17:30', name: '톈허청 · 톈환광장', cn: '天河城 · 天环广场', ll: [113.31726, 23.13505], zh: '天河城' },
      /* 산책과 음악분수가 같은 광장이다 — 핀 하나에 둘 다 적는다.
         25일엔 하이신사 분수가 중단 중이라 되돌아왔고, 화청광장 20:00 회차는 끝난 뒤였다. */
      /* 天河街21号 101. 좌표는 OSM 의 天河街 — 번지가 아니라 그 골목이다. */
      { n: '5', t: '18:47', name: '발마사지 · 정위안위안', cn: '郑远元专业修脚房 톈허제점 · 天河街21号101 · 1인 74위안쯤', ll: [113.31537, 23.13407], zh: '郑远元专业修脚房' },
      { n: '6', t: '19:57', name: '화청광장 → 하이신사', cn: '花城广场 · 海心沙 · 음악분수도 여기 — 25일은 놓쳤다', ll: [113.31898, 23.12253], zh: '花城广场' },
      /* 25일 밤 포시즌스에서 나와 지나는 길에 외경만 봤다 — 선에 넣는다 */
      /* 분수 자리는 12번 화청광장과 같은 광장이다 — 핀이 겹쳐 보인다. */
      { n: '7', t: '20:15', name: '화청광장 음악분수', cn: '花城广场 · 장소는 갔는데 분수는 끝나 바닥만 젖어 있었다', ll: [113.31898, 23.12253], zh: '花城广场' },
      { n: '8', t: '21:00', name: '2차 · 포시즌스', cn: '广州四季酒店 · 광저우IFC · 70층 중정 라운지 · 99층 톈바', ll: [113.31797, 23.12043], zh: '广州四季酒店' },
      { n: '9', t: '21:40', name: '광둥성박물관 · 도서관', cn: '广东省博物馆 · 广州图书馆 · 야경으로 외경만', ll: [113.32142, 23.1174], zh: '广东省博物馆' },
      /* 거리 핀이다. OSM 이 兴盛路 를 두 토막으로 들고 있어 그 가운데에 찍었다. */
      { n: '10', t: '22:00', name: '싱성루', cn: '兴盛路 · 주강신성 술집 거리로 알려졌는데 밤 10시에 비어 있었다 · 허탕', ll: [113.32408, 23.1235], zh: '兴盛路' },
    ],
    sat: [
      /* 늦게 일어나 짠시루에서 시작해 解放北路 를 따라 남하한다. 후보를 전부
         늘어놓고 현장에서 뺀다 — 먼저 닫는 순서는 구이화강 14:30,
         사찰 둘 16:30, 박물관 둘 17:30 이다.
         ★2026-12-26: 이 배열이 27일 내용으로 통째로 덮여 있었다. 핀이
           엉뚱한 데 찍혀 있어도 번호만 1~15 로 맞아 검사를 통과했다. */
      { n: '1', t: '13:00', name: '짠시루', cn: '站西路 · 참서로 · 신발 도매', ll: [113.23772, 23.15114], zh: '站西路' },
      /* 실제로 간 저녁이다. 좌표는 고덕 GCJ-02 를 WGS-84 로 되짚은 값 —
         그대로 썼으면 620m 밀렸다. */
      { n: '2', t: '21:00', name: '반중산 라오훠궈', cn: '半重山老火锅越秀店 · 충칭식 · 中山三路 大东门 2층 · 287위안을 215위안에', ll: [113.27583, 23.12948], zh: '半重山老火锅越秀店' },
      { n: '3', t: '18:50', name: '둥산커우', cn: '东山口 · 붉은 벽돌 골목', ll: [113.29109, 23.12709], zh: '东山口' },
      /* OSM 에 柏园 건물이 없다. 고덕 지도에서 이 건물은 培正一横路 남쪽 ·
         培正路 서쪽 · 竺园 동쪽 블록에 걸쳐 있어, 두 길(OSM 113.29214,23.12103 과
         113.29183,23.12201) 사이에 찍었다. 중공3대 회지 기념관에서 동쪽 150m 다.
         고덕 공유 링크를 받으면 건물 좌표로 바꾼다. */
      { n: '4', t: '19:10', name: '임시정부 옛터 · 백원', cn: '柏园 · 恤孤院路12号 · 다녀왔다 · 1920년대 중서 절충 주택 · 1928년 史语所 창립지 · 10:00~20:00', ll: [113.29199, 23.12152], zh: '柏园' },
      /* 백원이 있는 그 골목 전체다. 좌표는 OSM 의 新河浦路 — 백원에서 남쪽 300m. */
      { n: '5', t: '19:35', name: '신허푸 골목', cn: '新河浦历史文化街区 · 1910~30년대 화교 양옥 단지 · 춘원 新河浦路22-24号 · 중공3대 회지 恤孤院路3号', ll: [113.29188, 23.12003], zh: '新河浦路' },
      /* OSM 에 大佛寺 와 千年古道遗址 가 없다. 좌표는 Nominatim 이 준
         北京路步行街 (113.25857, 23.12785) 을 기준으로 잡은 어림값이다 —
         대불사는 거기서 西湖路 를 따라 서쪽 250m 다. 고덕 공유 링크를 받으면 바꾼다. */
      { n: '6', t: '20:00', name: '언닝류푸지', cn: '恩宁刘福记东华东路店 · 다녀왔다 · 土猪鲜虾蟹子云吞面 21위안 · 빕 구르망 2022~2025 · 죽승면', ll: [113.28694, 23.12322], zh: '恩宁刘福记东华东路店' },
      /* 탕후루 가게 좌표가 OSM 에 없다. 둥산백화 서쪽 署前路 쪽이라
         둥산커우 핀과 란팡위안 핀 사이로 잡은 어림값이다. */
      { n: '7', t: '20:30', name: '탕후루 · 찬바이메이', cn: '馋百妹冰糖葫芦 · 다녀왔다 · 딸기와 포도 12위안', ll: [113.29080, 23.12550], zh: '馋百妹冰糖葫芦' },
      { n: '8', t: '20:55', name: '다포쓰', cn: '大佛寺 · 다녀왔다 · 영남 5대 총림 · 1663년 상가희가 중건하며 구리 삼존불을 모셨다 · 조명 19:00~21:30', ll: [113.25612, 23.12710], zh: '大佛寺' },
      { n: '9', t: '21:10', name: '베이징루 · 첸녠구다오', cn: '北京路 千年古道遗址 · 다녀왔다 · 2002년 발굴 · 당대부터 민국까지 길이 11겹 · 바로 북쪽에 千年古楼遗址(拱北楼)', ll: [113.25857, 23.12720], zh: '北京路步行街' },
      { n: '10', t: '22:00', name: '(선택) 발마사지 · 정위안위안', cn: '郑远元专业修脚房 东华东路店 · 新河浦路88号 · 50분 78위안', ll: [113.28845, 23.12223], zh: '郑远元专业修脚房东华东路店', opt: 1 },
    ],
    sun: [
      { n: '1', t: '10:15', name: '천자츠 (외관)', cn: '陈家祠 · 벽돌 조각 20분 · 안은 10위안, 위챗 예약만', ll: [113.24013, 23.12983], zh: '陈家祠' },
      { n: '2', t: '12:10', name: '리즈완융', cn: '荔枝湾涌 · 여지만', ll: [113.22726, 23.12176], zh: '荔枝湾涌' },
      { n: '3', t: '12:40', name: '융칭팡', cn: '永庆坊', ll: [113.2329, 23.1175], zh: '永庆坊' },
      { n: '4', t: '', name: '리샤오룽 쭈쥐', cn: '李小龙祖居 · 이소룡 생가', ll: [113.23175, 23.11794], zh: '李小龙祖居' },
      { n: '5', t: '', name: '웨쥐예술박물관', cn: '粤剧艺术博物馆', ll: [113.23299, 23.11817], zh: '粤剧艺术博物馆' },
      { n: '6', t: '14:10', name: '샹샤주 보행가', cn: '上下九步行街', ll: [113.24396, 23.11834], zh: '上下九步行街' },
      { n: '7', t: '15:00', name: '샤멘다오', cn: '沙面岛 · 사면도', ll: [113.23931, 23.10947], zh: '沙面岛' },
      { n: '8', t: '16:00', name: '바이어탄 완샹청', cn: '白鹅潭万象城', ll: [113.23082, 23.10548], zh: '白鹅潭万象城' },
      { n: '9', t: '16:50', name: '쥐룽완 타이구리', cn: '聚龙湾太古里', ll: [113.24116, 23.09343], zh: '聚龙湾太古里' },
      { n: '10', t: '17:20', name: '타이구창 부두', cn: '太古仓码头 · 일몰 17:48', ll: [113.24757, 23.08942], zh: '太古仓码头' },
      /* ★★이 둘(1번·5번)은 **건물 노드가 지도에 없다** — 고덕 웹으로도 확인하려
           했으나 검색이 막히고 로그인을 요구해서, 기사와 지도 데이터를 맞대어
           자리를 좁혔다. 둘 다 '그 건물' 이 아니라 **바로 옆의 확실한 자리**다.
         · 자오궁차오: 招工 모임이 2018년 하천 정비 뒤 **차오난신제(桥南新街)** 로
           옮겨졌다. 다리는 그 옆 大塘涌 위다. 광저우타워까지 2.84km 로, 기사가
           말하는 '약 3km' 와 맞는다.
         · OneM: 2025년 말에 연 신축이라 아직 지도에 없다. 주소가 新港东路69号 이고
           모뎨사역에서 걸어간다 — 그 역의 신강동로 쪽 자리에 찍었다. 주장 파티에서
           1.04km 로, 일정의 '걸어서 20분' 과 맞는다.
         ⚠ 둘 다 현장에서 고덕으로 한 번 더 확인하는 편이 낫다. 팝업에도 적어 뒀다. */
      { n: '11', t: '10:20', name: '다탕 자오궁차오', cn: '大塘招工桥 · 핀은 사람이 모이는 桥南新街 — 다리는 그 옆 大塘涌 위다', ll: [113.31724, 23.08337], zh: '大塘招工桥', off: 1 },
      { n: '12', t: '11:00', name: 'TIT 촹이위안', cn: 'T.I.T创意园 · 옛 방직공장', ll: [113.31975, 23.10113], zh: 'T.I.T创意园', off: 1 },
      /* 트램 '광저우타워역' 노드가 따로 없어 **광저우타워** 를 찍었다(바로 옆이다) */
      /* 丽影广场 은 커춘역 위다. 커춘 코코넛 닭이 '커춘 일대' 였는데 여기서 72m 라,
         그 집이 이 안일 수도 있다 — 확인은 못 했다. */
      { n: '13', t: '11:20', name: '(선택) 리잉광장', cn: '丽影广场 · 츠강 종합몰 · TIT 에서 573m · 몰이라 10시쯤 연다', ll: [113.315, 23.09836], zh: '丽影广场', opt: 1, off: 1 },
      { n: '14', t: '11:50', name: '하이주 트램 (광저우타워역)', cn: '海珠有轨电车广州塔站 · 핀은 타워 · 2위안', ll: [113.31915, 23.10901], zh: '海珠有轨电车广州塔站', off: 1 },
      { n: '15', t: '12:10', name: '주장 파티', cn: '珠江琶醍 · 강변 맥주거리', ll: [113.33423, 23.11043], zh: '珠江琶醍', off: 1 },
      { n: '16', t: '12:40', name: 'OneM 붉은 나선계단', cn: 'OneM当代艺术中心 · 新港东路69号 · 핀은 磨碟沙站 — 거기서 걸어간다', ll: [113.33625, 23.10122], zh: 'OneM当代艺术中心', off: 1 },
      { n: '17', t: '17:20', name: '하이신차오', cn: '海心桥 · 해심교 · 일몰 17:49', ll: [113.31354, 23.1111], zh: '海心桥', off: 1 },
      { n: '18', t: '13:30', name: '구이화강 가죽 도매', cn: '桂花岗 · 解放北路 구이화강~쯔위안강로 · 14:30 에 닫는다', ll: [113.25833, 23.1518], zh: '桂花岗', opt: 1, off: 1 },
      { n: '19', t: '14:00', name: '류화후공원 백궁', cn: '流花湖公园', ll: [113.24455, 23.13947], zh: '流花湖公园', off: 1 },
      { n: '20', t: '15:00', name: '광샤오쓰', cn: '光孝寺 · 광효사 · 16:30 마감', ll: [113.25119, 23.13192], zh: '光孝寺', off: 1 },
      { n: '21', t: '15:45', name: '류룽쓰', cn: '六榕寺 · 육용사 · 16:30 마감', ll: [113.25454, 23.13047], zh: '六榕寺', off: 1 },
      { n: '22', t: '16:20', name: '스스성신다자오탕', cn: '石室圣心大教堂 · 12/26~27 은 안이 닫혀 광장만', ll: [113.25473, 23.1174], zh: '石室圣心大教堂', off: 1 },
      { n: '23', t: '17:00', name: '난웨왕박물원 왕묘', cn: '南越王博物院王墓展区 · 17:30 마감 · 숙소 앞 조타의 손자 묘다', ll: [113.25563, 23.14069], zh: '南越王博物院王墓展区', off: 1 },
      { n: '24', t: '17:30', name: '웨슈공원 우양석상', cn: '五羊石像 · 越秀公园', ll: [113.2575, 23.14069], zh: '越秀公园五羊石像', off: 1 },
      { n: '25', t: '17:45', name: '전하이러우', cn: '镇海楼 · 광저우박물관 · 17:30 마감', ll: [113.26028, 23.1406], zh: '镇海楼', off: 1 },
      { n: '26', t: '18:10', name: '중산기념당', cn: '中山纪念堂 · 쑨원 기념 대강당', ll: [113.25933, 23.13559], zh: '中山纪念堂', off: 1 },
      { n: '27', t: '19:30', name: '얼사다오 강변 잔디밭', cn: '二沙岛 · 이사도', ll: [113.29807, 23.11261], zh: '二沙岛', off: 1 },
      /* 25일에 놓친 분수다. 하이신사가 아니라 화청광장 쪽이 하는 곳 —
         좌표는 25일 것과 같은 광장이다. */
      { n: '28', t: '20:00', name: '화청광장 음악분수', cn: '花城广场 · 토 · 일은 15:00 과 20:00 두 회차 · 월 · 목 정비', ll: [113.31898, 23.12253], zh: '花城广场', off: 1 },
    ],
    mon: [
      { n: '✈', t: '13:00', name: '바이윈공항 T2 → 17:30 CZ339', cn: '广州白云国际机场T2航站楼 · 수속 마감 16:45', ll: AIR, zh: '广州白云国际机场T2航站楼', far: 1 },
      { n: '1', t: '08:30', name: '(선택) 스산항 의류 도매', cn: '十三行路 · 신중국대하 일대 · 6:30~7:00 에 열고 14:00~15:30 에 닫는다', ll: [113.24696, 23.11364], zh: '十三行路', opt: 1 },
      { n: '2', t: '10:20', name: '이더루 → 하이주광장 → 옌장시루', cn: '一德路 · 海珠广场 · 沿江西路 (가운데 광장에 찍었다)', ll: [113.26033, 23.11696], zh: '沿江西路' },
      { n: '3', t: '11:00', name: '베이징루 낮 산책', cn: '北京路步行街', ll: [113.26386, 23.1235], zh: '北京路步行街' },
    ],
  };

  /* ── 먹을 곳 ──────────────────────────────────────────────────────────
     ★번호 없는 **작은 점**이다. 일정의 '고르는 곳' 이라 동선의 한 칸이 아니다 —
       그래서 선에도, 화면 맞춤에도 넣지 않는다.
     ★★가게가 OSM 에 없으면 **그 가게의 거리**에 찍는다(충칭에서 쓴 방법). 이름으로
       찾으면 같은 체인의 **다른 지점**이 잡혀 수 km 밖에 서기 때문에, 중문명이나
       공식 주소에 적힌 길을 받아 거기에 둔다. 어느 길인지는 who 에 적어 둔다.
       전부 그 일정의 자리에서 100~800m 안에 떨어지는 것을 확인했다(2026-12-24).
     ★27곳 **전부** 찍혔다. 그중 둘(丽的面家 · 同仁四季)은 실제 지점이 서관이라
       25일 야식 칸으로 옮겼다 — 둘 다 베이징루에서 3.2km이고, 그 사실을 쪽지에
       적는다. 거리를 알고 고르는 편이 낫다.
     ★같은 자리의 둘은 점 하나에 묶고, **번호 핀과 같은 자리면 그 핀의 쪽지에
       합친다** — 포개 두면 13px 점이 27px 핀 뒤에 완전히 숨는다. */
  var E = {
    fri: [
      { t: '13:10', slot: '점심 후보', ll: [113.3216, 23.13464], who: '차오파 (潮发) · 페이다추 (费大厨) · 룽이 쯔란촨웨이 (榕意·自然川味, 3F 东街 B020c) — 셋 다 정자광장 안', zh: '正佳广场' },
      { t: '13:10', slot: '점심 후보', ll: [113.31721, 23.15223], who: '블루 하이디라오 (海底捞) · 1인 훠궈 · 핀은 中泰国际广场 — 톈허 북쪽이라 디디 10분', zh: '海底捞林和西路店' },
      /* 天河路383号 는 **타이구후이** 주소였다. IGC 는 珠江新城 兴民路222号, 례더역과
         이어진다 — 정자광장이 아니라 화청광장 쪽(601m)이라 저녁 칸으로 옮겼다. */
      { t: '18:15', slot: '저녁 후보', ll: [113.32393, 23.11961], who: '칭춘푸먼 (庆春朴门) · 비건 트러플 볶음밥 · IGC 5층 L524 · 핀은 兴民路 — 화청광장에서 601m', zh: '庆春朴门天汇广场店' },
      /* 자리는 아는데 동선에서 멀다 — 강 건너 하이주구 남쪽이다. 숨기지 않고
         찍고 거리를 적는다. 여는 시간은 확인하지 못했다. */
      /* 아래 둘은 고덕 공유 링크에서 **가게 좌표**를 받아 GCJ→WGS 로 되돌린 것이다.
         거리에 찍은 핀이 아니라 가게 자리다. */
      { t: '18:15', slot: '저녁 후보', ll: [113.3229, 23.11755], who: '빙성 맛 주강신성점 (炳胜品味) · 26일 하이인 본점과 같은 집이다 · 크리스피 차슈 · 冼村路2号 3~4층 — 광둥성박물관 맞은편 152m', zh: '炳胜品味珠江新城店' },
      { t: '', slot: '디저트 후보', ll: [113.31637, 23.12264], who: '야인선생 젤라또 (野人先生) · 리조+피스타치오 · 高德置地 春광장 B2 — 화청광장에서 267m · 21시 이후 1+1 후기', zh: '野人先生高德置地春广场店' },
      /* 六运三街 는 OSM 에 없다 — 그 골목이 속한 **류윈 단지**에 찍는다.
         정자광장에서 375m 로, 들은 '걸어서 5분' 과 맞는다. */
      { t: '', slot: '디저트 후보', ll: [113.31761, 23.13286], who: '위이탕수이 (愉意糖水) · 망고빙수 · 핀은 六运三街31号 가 속한 류윈 단지 — 정자광장에서 375m', zh: '愉意糖水' },
      { t: '18:15', slot: '저녁 · 2차', ll: [113.31797, 23.12043], who: '쓰지 70층 중정 라운지 · 톈바 99층 — 같은 호텔', zh: '广州四季酒店' },
      { t: '18:15', slot: '저녁 후보', ll: [113.32153, 23.1225], who: '쑹촨차이 (宋·川菜) · 테이블에서 썰어 주는 베이징덕 · 高德置地 冬광장 4층 — 화청광장에서 260m', zh: '宋川菜珠江新城店' },
      /* 가게 이름이 안 알려져 있다 — '광저우타워 보이는 코코넛 닭' 이 전부다.
         지어내지 않고 커춘(客村) 일대에 찍고 그렇게 적는다. 강 건너가 아니라
         TIT 바로 옆(551m)이라 오전 칸으로 옮겼다. */
    ],
    sat: [
      /* 성당 정면 카페. 성당을 보는 토요일 08:30 에는 아직 닫혀 있고(10 시 개점),
         그 앞을 다시 지나는 28일은 월요일 휴무라 어느 날에도 일정에 못 넣었다.
         그래도 점으로는 찍어 둔다 — 자리가 좋아 시간이 어긋나면 눈에 띄라고.
         핀은 **거리**(劳动路) 다. OSM 에서 성당 114m 로 자료와 맞는다. */
      { t: '', slot: '카페 후보', ll: [113.25486, 23.11638], who: '모틀 석실점 (MOTTLE) · 성당 정면 · 劳动路17号 · 화~일 10:00~19:00, 월 휴무', zh: '劳动路' },
      /* 웬징루는 **거리** 좌표다 — 한인타운 한 블록이라 가게가 아니라 그 거리에 찍는다 */
      { t: '13:30', slot: '점심 후보', ll: [113.24809, 23.17495], who: '웬징루 한식당 · 양꼬치집 (远景路) · 핀은 그 거리다', zh: '远景路' },
      { t: '', slot: '간식 후보', ll: [113.28569, 23.12454], who: '펀팡 (芬芳) · 망고 디저트 · 핀은 东湖路', zh: '芬芳甜品东湖店' },
      { t: '', slot: '간식 후보', ll: [113.28694, 23.12322], who: '언닝류푸지 (恩宁刘福记) · 빕 구르망 완탕면 · 핀은 东华东路', zh: '恩宁刘福记东华东路店' },
      { t: '', slot: '간식 후보', ll: [113.28674, 23.12273], who: '자르찬줘 (假日餐桌) · 둥산커우 디저트 카페 · 市场南街10号103 — 19:00 에 닫는다 · 맛은 아쉬웠다는 후기', zh: '假日餐桌' },
      { t: '', slot: '간식 후보', ll: [113.29057, 23.12411], who: '란팡위안 둥산커우점 (兰芳园榴莲糖水) · 두리안 탕수이 · 庙前直街14号', zh: '兰芳园榴莲糖水东山口店' },
      { t: '18:45', slot: '저녁 후보', ll: [113.28008, 23.10718], who: '빙성핀웨이 하이인 본점 (炳胜品味) · 东晓路33号 · 020-3428-6911', zh: '炳胜品味海印总店' },
      { t: '18:45', slot: '저녁 후보', ll: [113.3286, 23.13756], who: '빙성 톈허점 (炳胜) · 天河东路168号 · 본점 예약이 안 되면', zh: '炳胜天河店' },
    ],
    sun: [
      { n: '1', t: '10:15', name: '천자츠 (외관)', cn: '陈家祠 · 벽돌 조각 20분 · 안은 10위안, 위챗 예약만', ll: [113.24013, 23.12983], zh: '陈家祠' },
      { n: '2', t: '12:10', name: '리즈완융', cn: '荔枝湾涌 · 여지만', ll: [113.22726, 23.12176], zh: '荔枝湾涌' },
      { n: '3', t: '12:40', name: '융칭팡', cn: '永庆坊', ll: [113.2329, 23.1175], zh: '永庆坊' },
      { n: '4', t: '', name: '리샤오룽 쭈쥐', cn: '李小龙祖居 · 이소룡 생가', ll: [113.23175, 23.11794], zh: '李小龙祖居' },
      { n: '5', t: '', name: '웨쥐예술박물관', cn: '粤剧艺术博物馆', ll: [113.23299, 23.11817], zh: '粤剧艺术博物馆' },
      { n: '6', t: '14:10', name: '샹샤주 보행가', cn: '上下九步行街', ll: [113.24396, 23.11834], zh: '上下九步行街' },
      { n: '7', t: '15:00', name: '샤멘다오', cn: '沙面岛 · 사면도', ll: [113.23931, 23.10947], zh: '沙面岛' },
      { n: '8', t: '16:00', name: '바이어탄 완샹청', cn: '白鹅潭万象城', ll: [113.23082, 23.10548], zh: '白鹅潭万象城' },
      { n: '9', t: '16:50', name: '쥐룽완 타이구리', cn: '聚龙湾太古里', ll: [113.24116, 23.09343], zh: '聚龙湾太古里' },
      { n: '10', t: '17:20', name: '타이구창 부두', cn: '太古仓码头 · 일몰 17:48', ll: [113.24757, 23.08942], zh: '太古仓码头' },
      { n: '11', t: '18:45', name: '다포쓰', cn: '大佛寺 · 대불사', ll: [113.26265, 23.12493], zh: '大佛寺' },
      { n: '12', t: '20:40', name: '베이징루 · 첸녠구다오', cn: '北京路步行街 · 천년고도 유리바닥', ll: [113.26386, 23.1235], zh: '北京路步行街' },
    ],
    mon: [
      { t: '11:30', slot: '점심 후보', ll: [113.26386, 23.1235], who: '뎬두더 (点都德) 北京路352号 · 민지 (民记) — 둘 다 베이징루', zh: '点都德' },
      { t: '11:30', slot: '점심 후보', ll: [113.26992, 23.12541], who: '인지창펀 (银记肠粉) · 공항 가기 전 가볍게', zh: '银记肠粉惠福东路' },
    ],
  };

  var DAYS = ['fri', 'sat', 'sun', 'mon'];
  DAYS.forEach(function (d) {
    P[d].forEach(function (p) { if (p.zh) BYZH[p.zh] = p.ll; });
    E[d].forEach(function (p) { if (p.zh && !BYZH[p.zh]) BYZH[p.zh] = p.ll; });
  });

  if (!$('map')) return;
  var note = function (msg) { $('map').innerHTML = '<div style="padding:20px;color:var(--sub)">' + msg + '</div>'; };
  var MT = (typeof MAPTILER_KEY === 'string' && MAPTILER_KEY) ? MAPTILER_KEY : '';
  if (!MT) { note('지도 키가 없습니다 — js/map-config.js 를 확인하세요.'); return; }
  if (typeof maplibregl === 'undefined') { note('지도를 불러오지 못했어요. 인터넷 연결을 확인하세요.'); return; }

  var map;
  try {
    maplibregl.setWorkerUrl('/js/vendor/maplibre-gl-csp-worker-5.24.0.js');
    /* 이 문서는 밝은 테마가 기본이고 기기 설정을 따라간다 — 지도도 따라가게 둔다.
       streets 를 고른 것은 **골목과 지명이 필요**해서다(충칭과 같은 이유). */
    map = new maplibregl.Map({
      container: 'map',
      style: 'https://api.maptiler.com/maps/streets-v2' + (DARK ? '-dark' : '') + '/style.json?key=' + MT,
      center: [113.265, 23.123], zoom: 12,
      attributionControl: false,
      scrollZoom: false,                    // 긴 페이지 안이다 — 굴리면 페이지가 내려가야 한다
      dragRotate: false, touchPitch: false,
      localIdeographFontFamily: "'PingFang SC','Microsoft YaHei','Noto Sans SC','Apple SD Gothic Neo','Noto Sans KR',sans-serif",
    });
  } catch (e) {
    note('이 브라우저에서 지도를 열지 못했습니다 (WebGL 미지원).');
    return;
  }
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  /* ★현재 위치. 색은 guangzhou.html 에서 초록으로 돌려 놓았다.
     ★중국에서는 기기가 GPS 값을 GCJ-02 로 비틀어 내주는 일이 있다 — 지도는
       WGS-84 라 그런 기기에서는 점이 400~500m 밀린다. 비틀지 않는 쪽이
       많아 일단 받은 값을 그대로 찍고, 어긋나면 그때 되돌린다. */
  var geo = new maplibregl.GeolocateControl({
    positionOptions: { enableHighAccuracy: true },
    trackUserLocation: true,
    showAccuracyCircle: true
  });
  map.addControl(geo, 'top-right');
  map.on('load', function () {
    setTimeout(function () { try { geo.trigger(); } catch (e) {} }, 700);
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  /* ★compact 인데도 펼친 채로 뜬다(실측). 접어서 ⓘ 하나만 남긴다 — 누르면 펼쳐진다.
     지우지는 않는다: MapTiler 약관과 OSM(ODbL) 이 요구하는 표시이고, 빼면 키가 막힌다. */
  var attOpen = false;
  function foldAtt() {
    var at = document.querySelector('.maplibregl-ctrl-attrib');
    if (!at) return;
    /* MapLibre 는 크기를 다시 잴 때마다 compact-show 를 **도로 붙인다**(실측).
       그래서 한 번 떼는 걸로는 안 되고, 다시 잰 뒤마다 떼어야 한다.
       단, 사람이 ⓘ 를 눌러 펼친 것은 건드리지 않는다. */
    if (!attOpen) at.classList.remove('maplibregl-compact-show');
    var b = at.querySelector('.maplibregl-ctrl-attrib-button');
    if (b && !b.dataset.hooked) {
      b.dataset.hooked = '1';
      b.addEventListener('click', function () {
        setTimeout(function () {
          attOpen = at.classList.contains('maplibregl-compact-show');
        }, 0);
      });
    }
  }
  map.on('idle', foldAtt);
  map.on('resize', foldAtt);
  map.on('moveend', foldAtt);
  /* ★한 번이라도 그려진 뒤의 error 는 알리지 않는다. 이 쪽지는 '로컬에서 키가
     막혀 지도가 아예 안 뜬다' 를 알리려는 것인데, 배포 주소에서도 타일 한 장이
     늦으면 떠서 **거짓말**을 했다(실측). 지도가 뜬 뒤의 실패는 알릴 일이 아니다. */
  var told = false, drew = false;
  map.on('load', function () { drew = true; });
  map.on('error', function () {
    if (told) return;
    told = true;
    /* error 는 지도가 다 뜨기 **전에** 먼저 날 수 있다 — 타일 한 장이 늦으면
       그렇다. 그래서 바로 알리지 않고 몇 초 기다렸다가, 그때도 안 떴을 때만
       알린다. 먼저 알렸다가 지도가 뜨면 거짓말이 되기 때문이다. */
    setTimeout(function () {
      if (drew) return;
      $('map').insertAdjacentHTML('beforeend',
        '<div style="position:absolute;left:12px;bottom:12px;right:12px;padding:8px 10px;'
        + 'background:var(--card);border:1px solid var(--line);border-radius:8px;'
        + 'color:var(--sub);font-size:12.5px">지도 타일을 못 받았어요 — 배포 주소에서만 열립니다.</div>');
    }, 2600);
  });

  /* ── 핀 ──────────────────────────────────────────────────────────────
     팝업 안에 '고덕으로 열기' 를 둔다 — 지도를 보다가 바로 길찾기로 넘어가는 자리다. */
  /* 같은 자리끼리 묶는다. 번호 핀이 선 자리의 것은 EATPIN 으로 보내 그 핀의
     쪽지에 붙이고, 나머지만 작은 점이 된다. */
  var EATPIN = {}, EATDOT = {};
  DAYS.forEach(function (d) {
    var pinAt = {};
    P[d].forEach(function (p) { pinAt[p.ll.join()] = 1; });
    EATPIN[d] = {}; EATDOT[d] = [];
    var by = {};
    E[d].forEach(function (p) { (by[p.ll.join()] = by[p.ll.join()] || []).push(p); });
    Object.keys(by).forEach(function (k) {
      if (pinAt[k]) EATPIN[d][k] = by[k];
      else EATDOT[d].push(by[k]);
    });
  });
  function eatHTML(list) {
    return list.map(function (p) {
      return '<span class="eat">' + (p.t ? p.t + ' ' : '') + p.slot + '</span> ' + p.who;
    }).join('<br>');
  }

  var eats = {};
  DAYS.forEach(function (d) {
    eats[d] = EATDOT[d].map(function (g) {
      var p = g[0];
      var el = document.createElement('div');
      el.className = 'dot';
      el.style.background = EATC;
      /* 글에서 이 점을 되찾는 열쇠. 한 점에 여러 집이 묶여 있을 수 있다. */
      el.dataset.zh = g.map(function (x) { return x.zh; }).join('|');
      var pop = new maplibregl.Popup({ offset: 11, maxWidth: 'min(272px,76vw)' })
        .setHTML('<b>먹을 곳 ' + (g.length > 1 ? g.length + '곳' : '') + '</b>' + eatHTML(g)
          + '<br><a href="#" class="amap" data-zh="' + p.zh + '">고덕으로 열기 →</a>');
      el.addEventListener('click', function () {
        map.easeTo({ center: p.ll, offset: [0, 72], duration: 320 });
      });
      return new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(p.ll).setPopup(pop).addTo(map);
    });
  });

  var markers = {};
  DAYS.forEach(function (d) {
    markers[d] = P[d].map(function (p) {
      var el = document.createElement('div');
      /* 공항과 숙소는 번호가 아니다 — 글의 타임라인과 똑같이 비행기·침대
         모양으로 세운다. 글자 대신 CSS 가 그린다(guangzhou.html 의 .pin.air/.stay). */
      var mark = p.n === '\u2708' ? ' air' : (p.n === '\uc219' ? ' stay' : '');
      el.className = 'pin' + (p.opt ? ' opt' : '') + (p.off ? ' off' : '') + mark;
      el.style.background = C[d];
      el.style.color = PINK;
      if (!mark) el.textContent = p.n;
      var mine = EATPIN[d][p.ll.join()];
      var html = '<b>' + (p.t ? p.t + ' · ' : '') + p.name + '</b><br>' + p.cn
        + '<br><a href="#" class="amap" data-zh="' + p.zh + '">고덕으로 열기 →</a>'
        + (mine ? '<hr>' + eatHTML(mine) : '');
      var pop = new maplibregl.Popup({ offset: 16, maxWidth: 'min(272px,76vw)' }).setHTML(html);
      /* ★가장자리 핀을 누르면 쪽지가 판 밖으로 잘려 나갔다(오른쪽 끝 핀에서 글자가
         끊겼다). 누른 핀을 가운데로 데려오되 **조금 아래**에 둔다 — 쪽지는 핀 위에
         뜨므로 그 자리를 비워 주는 것이다. */
      el.addEventListener('click', function () {
        map.easeTo({ center: p.ll, offset: [0, 72], duration: 320 });
      });
      return new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(p.ll).setPopup(pop).addTo(map);
    });
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.amap');
    if (!a) return;
    e.preventDefault();
    var zh = a.dataset.zh;
    amapOpen(zh, BYZH[zh] || null);
  });

  /* ── 선 ──────────────────────────────────────────────────────────────
     ★스타일이 준비된 뒤에 얹는다. map.isStyleLoaded() 는 쓰지 않는다 — MapTiler
       스타일에 영원히 로드되지 않는 소스가 있어 늘 false 다(js/map.js 주석). */
  function lineOf(d) {
    var out = [];
    /* ★건너뛴 칸(off)도 뺀다 — 선이 안 간 곳을 지나면 다닌 길이 아니다. */
    P[d].forEach(function (p) { if (!p.opt && !p.far && !p.off) out.push(p.ll); });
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
    show(cur);
  });
  /* ★타일을 못 받으면 style.load 가 오지 않는다(키가 배포 주소에 묶여 있어 로컬이
     그렇다). 그때도 판은 떠 있으므로 idle 에서 한 번 더 맞춰 둔다 — 안 그러면
     컨테이너 크기가 잡히기 전의 fitBounds 가 그대로 남아 핀이 가장자리에서 잘린다. */
  map.once('idle', function () {
    show(cur);
  });

  /* ── 날짜 고르기 ─────────────────────────────────────────────────────
     '전체' 는 시내만 담고, '공항 포함' 이 바이윈공항까지 넣어 줌을 뺀다. */
  var cur = 'all';
  function show(day) {
    cur = day;
    DAYS.forEach(function (d) {
      var on = (day === 'all' || day === 'wide' || day === d);
      markers[d].forEach(function (m) { m.getElement().style.display = on ? '' : 'none'; });
      eats[d].forEach(function (m) { m.getElement().style.display = ''; });
      if (map.getLayer('r-' + d)) map.setLayoutProperty('r-' + d, 'visibility', on ? 'visible' : 'none');
    });
    var pts = [];
    if (day === 'wide') DAYS.forEach(function (d) { P[d].forEach(function (p) { pts.push(p.ll); }); });
    else if (day === 'all') DAYS.forEach(function (d) { pts = pts.concat(lineOf(d)); });
    else pts = lineOf(day).length ? lineOf(day) : P[day].map(function (p) { return p.ll; });
    var b = new maplibregl.LngLatBounds();
    pts.forEach(function (ll) { b.extend(ll); });
    /* 핀은 27px 짜리 원이고 좌표는 그 **가운데**다 — 여백이 반지름보다 좁으면
       가장자리 핀이 반만 보인다. 좁은 화면일수록 비율이 아프므로 조금 더 준다. */
    var pad = innerWidth < 520 ? 44 : 56;
    if (!b.isEmpty()) map.fitBounds(b, { padding: pad, maxZoom: 15, duration: 400 });
    [].forEach.call(document.querySelectorAll('.mapbar button'), function (x) {
      x.classList.toggle('on', x.dataset.day === day);
      x.setAttribute('aria-pressed', String(x.dataset.day === day));
    });
  }
  [].forEach.call(document.querySelectorAll('.mapbar button'), function (btn) {
    btn.addEventListener('click', function () { show(btn.dataset.day); });
  });

  /* ── 날짜 탭과 지도를 함께 움직인다 ────────────────────────────────
     지도는 제 섹션(#mapsec)에 있어 날짜 탭에서도 뜬다. 탭만 바뀌고 지도가
     '전체' 로 남으면 네 날의 선이 겹쳐 무엇이 오늘 길인지 읽을 수가 없다.
     숨어 있는 동안 컨테이너가 0px 라, 보이자마자 resize 를 한 번 해야
     fitBounds 가 제 크기로 다시 잡힌다. */
  var TAB = { 't-d25': 'fri', 't-d26': 'sat', 't-d27': 'sun', 't-d28': 'mon', 't-all': 'all' };
  Object.keys(TAB).forEach(function (id) {
    var r = document.getElementById(id);
    if (!r) return;
    r.addEventListener('change', function () {
      if (!r.checked) return;
      requestAnimationFrame(function () {
        map.resize();
        show(TAB[id]);
        [].forEach.call(document.querySelectorAll('.mapbar button'), function (x) {
          x.classList.toggle('on', x.dataset.day === TAB[id]);
        });
      });
    });
  });
  show('all');

  /* ── 글을 따라오는 지도 ──────────────────────────────────────────────
     날짜 탭 바로 밑에 지도를 붙여 두고, 글을 내리면 **그때 화면에 있는 곳**으로
     지도를 옮긴다. 지도와 글을 번갈아 보며 위아래로 오가던 걸 없애려는 것이다.
     붙는 순간을 재는 데 스크롤 위치를 쓰지 않는다 — 탭마다 지도의 높이가 달라
     기준점이 매번 바뀌기 때문이다. 지도 **앞에 1px 짜리 표식**을 세워 두고 그게
     탭 밑으로 사라지는지만 본다. */
  var mapsec = $('mapsec');
  var SEC2DAY = { d25: 'fri', d26: 'sat', d27: 'sun', d28: 'mon' };
  var navEl = document.querySelector('nav');
  var NAVH = navEl ? Math.round(navEl.getBoundingClientRect().height) : 66;
  /* ★이름을 curSpot 으로 둔다. 처음에 cur 라고 했다가 **날짜를 담고 있던**
     위쪽의 cur 를 덮어썼고, show(cur) 가 날짜 대신 null 을 받아 지도가
     통째로 터졌다(콘솔에 lineOf 에러). 같은 함수 안이라 var 가 하나로 합쳐진다. */
  var stuck = false, curSpot = null;
  document.documentElement.style.setProperty('--navh', NAVH + 'px');

  if (mapsec && 'IntersectionObserver' in window) {
    var sent = document.createElement('div');
    /* ★표식에 높이를 준 것은 **붙는 지점과 떨어지는 지점을 벌리려는** 것이다.
       1px 이면 경계에서 손가락이 조금만 흔들려도 붙었다 떨어졌다 하며 지도가
       펄럭였다. 40px 이면 그만큼 되올라가야 떨어진다. 자리는 안 차지한다. */
    sent.style.cssText = 'height:40px;margin-bottom:-40px';
    mapsec.parentNode.insertBefore(sent, mapsec);
    new IntersectionObserver(function (e) {
      /* 표식이 **위로** 사라졌을 때만 붙는다. 아래로 벗어난 건 글을 한참
         올린 것이라 지도는 제자리에 있어야 한다. */
      var s = !e[0].isIntersecting && e[0].boundingClientRect.top < NAVH;
      if (s === stuck) return;
      stuck = s;
      mapsec.classList.toggle('stuck', stuck);
      if (!stuck) { clearNow(); curSpot = null; }
    }, { rootMargin: '-' + NAVH + 'px 0px 0px 0px' }).observe(sent);
  }

  function clearNow() {
    [].forEach.call(document.querySelectorAll('.pin.now,.dot.now'), function (e) {
      e.classList.remove('now');
    });
  }

  /* ★따라갈 자리의 목록. 한 끼에 후보가 여럿인 항목은 **끼니 전체가 아니라
     후보 한 집씩**을 자리로 센다. 전에는 끼니 하나를 한 자리로 보고 후보
     네 집을 한 화면에 다 담았는데, 그러면 어느 집을 읽고 있는지와 상관없이
     지도가 같은 그림이라 따라오는 의미가 없다. 카드 한 장이 가운데 오면
     그 집 하나로 간다. */
  var SPOTS = null;
  function spots() {
    if (SPOTS) return SPOTS;
    SPOTS = [];
    [].forEach.call(document.querySelectorAll('.day .it'), function (li) {
      var o = li.querySelector('.opts');
      if (o && o.children.length) [].push.apply(SPOTS, o.children);
      else SPOTS.push(li);
    });
    return SPOTS;
  }

  /* 먹을 곳은 번호가 없다. 날짜에 매이지 않는 점이라 그렇다. 대신 그 자리가
     들고 있는 **중문 이름**으로 점을 되찾는다. */
  function focusEat(li) {
    var lls = [], keys = {};
    [].forEach.call(li.querySelectorAll('.zh .z'), function (z) {
      var t = z.textContent, ll = BYZH[t];
      if (ll) { lls.push(ll); keys[t] = 1; }
    });
    if (!lls.length) return;
    clearNow();
    [].forEach.call(document.querySelectorAll('.dot'), function (el) {
      var zz = (el.dataset.zh || '').split('|');
      for (var i = 0; i < zz.length; i++) {
        if (keys[zz[i]]) { el.classList.add('now'); return; }
      }
    });
    if (lls.length === 1) {
      map.easeTo({ center: lls[0], zoom: Math.max(map.getZoom(), 14.2), duration: 480 });
      return;
    }
    var b = new maplibregl.LngLatBounds(lls[0], lls[0]);
    lls.forEach(function (l) { b.extend(l); });
    map.fitBounds(b, { padding: 56, maxZoom: 15.2, duration: 480 });
  }

  function focusOn(li) {
    var sec = li.closest('.day');
    var d = sec && SEC2DAY[sec.id];
    if (!d) return;
    var n = li.getAttribute('data-n'), i = -1;
    P[d].forEach(function (p, k) { if (p.n === n) i = k; });
    if (i < 0) return;
    clearNow();
    markers[d][i].getElement().classList.add('now');
    /* 멀리 잡혀 있으면 조금 당겨 준다. 이미 가까우면 그대로 둔다 —
       보던 배율을 멋대로 바꾸지 않기 위해서다. */
    map.easeTo({ center: P[d][i].ll, zoom: Math.max(map.getZoom(), 14.2), duration: 480 });
  }

  function pick() {
    /* ★'지금 읽는 자리' 는 **지도 아래로 남은 칸의 한가운데** 다. 처음엔 지도
       바로 밑을 기준으로 삼았는데, 그러면 항목이 화면 **맨 밑에 고개를 내미는
       순간** 포커스가 넘어가 버린다 — 아직 읽지도 않은 곳으로 지도가 날아간다.
       그리고 항목의 **윗변이 아니라 한가운데**를 잰다. 글이 긴 항목은 윗변이
       지나가고도 한참 화면에 남아 있기 때문이다. */
    var mb = mapsec.getBoundingClientRect().bottom;
    var line = mb + (innerHeight - mb) / 2;
    var best = null, bd = 1e9;
    spots().forEach(function (li) {
      var r = li.getBoundingClientRect();
      if (!r.height) return;            // 숨어 있는 날짜는 높이가 0 이다
      var dd = Math.abs(r.top + r.height / 2 - line);
      if (dd < bd) { bd = dd; best = li; }
    });
    if (!best || best === curSpot) return;
    curSpot = best;
    if (best.hasAttribute('data-n')) focusOn(best);
    else focusEat(best);
  }

  /* ★★스크롤하는 **매 프레임마다** 이걸 돌렸더니 지도가 덜덜 떨렸다. 자리가
     여든 곳이라 프레임마다 여든 번 위치를 재느라 메인 스레드가 막혔고, 자리가
     바뀔 때마다 새 easeTo 가 들어와 지도가 쉴 새 없이 다시 겨눴다.
     손이 움직이는 동안에는 가만히 두고, **멈추면 그때 한 번** 간다.
     계속 밀고 있을 때를 위해 0.45초에 한 번은 따라가되, 그 이상은 하지 않는다. */
  var dbT = 0, lastPick = 0;
  addEventListener('scroll', function () {
    if (!stuck) return;
    clearTimeout(dbT);
    var now = performance.now();
    if (now - lastPick > 450) { lastPick = now; pick(); }
    else dbT = setTimeout(function () { lastPick = performance.now(); pick(); }, 130);
  }, { passive: true });

  /* ★첫날 밤 묵는 城市假期酒店 人和지하철역점 (白云区 西城路8号 人和商业中心 C1栋).
     고덕이 준 값은 GCJ-02 라 그대로 쓰면 620m 밀린다 — 바꿔 둔 값은
     [113.288652, 23.344458] (WGS-84) 이고, 공항에서 직선 5.4km 로 자료의
     도로거리 6.1km 와 맞는다. 지도에는 찍지 않는다: 북쪽으로 한참 떨어져 있어
     25일 지도가 그쪽으로 늘어나면 정작 걸어 다닐 시내가 작아진다.
     글의 고덕 단추는 좌표를 바로 찍는 marker 주소다(GCJ-02 그대로). */

  /* ── 새 판 집어오기 ───────────────────────────────────────────────────
     ★홈 화면에 더한 앱이 **옛 화면을 되살리는** 일이 세 번 반복됐다. 앱을
       완전히 닫았다 열어도 그랬다. 문서에는 no-cache 를 걸어 두었으니
       브라우저 설정의 문제가 아니라, 중간 어딘가(엣지 캐시, iOS 가 홈 화면
       앱에 따로 주는 저장소)가 옛 응답을 들고 있는 것으로 보인다.
     ★그래서 **캐시를 아예 비켜서** 묻는다. 주소 끝에 시각을 붙이면 어느
       캐시에도 같은 항목이 없어 반드시 서버까지 간다. 받아 온 글에서
       guangzhou.js 의 판 번호만 꺼내 내 것과 견준다.
     ★다르면 **판을 붙인 주소로 갈아탄다.** 그 주소 역시 캐시에 없는 URL 이라
       문서도 새로 받는다. location.replace 라 뒤로 가기에 남지 않는다.
     ★같은 판으로 두 번 갈아타지 않는다 — 서버가 새 판을 알려 주는데도 계속
       옛 글이 오는 상황이면 되돌이에 빠지기 때문이다.
     문서 하나는 29KB 다. 같은 판이면 아무 일도 일어나지 않는다. */
  var MYV = (function () {
    var s = document.querySelector('script[src*="guangzhou.js"]');
    var m = s && s.getAttribute('src').match(/v=(\d+)/);
    return m ? m[1] : null;
  })();

  /* ★열자마자 한 번, 그리고 화면에 올라오며 또 한 번 — 둘이 겹쳐 같은 글을
     두 번 받았다(실측). 10초 안에는 다시 묻지 않는다. */
  var askedAt = 0;
  function checkNew() {
    if (!MYV || Date.now() - askedAt < 10000) return;
    askedAt = Date.now();
    fetch(location.pathname + '?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) {
        if (!t) return;
        var m = t.match(/guangzhou\.js\?v=(\d+)/);
        if (!m || m[1] === MYV) return;
        if (sessionStorage.getItem('gzv') === m[1]) return;
        try { sessionStorage.setItem('gzv', m[1]); } catch (e) {}
        location.replace(location.pathname + '?v=' + m[1]);
      })
      .catch(function () {});
  }
  checkNew();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') checkNew();
  });
})();
