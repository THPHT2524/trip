# 화면에 쓰는 글꼴을 전부 저장소 안으로 가져온다.
#   왜: vercel.json 의 CSP 가 font-src 'self' 라 구글 폰트 CDN 은 **차단된다.**
#       그리고 --body 가 시스템 글꼴이면 iOS(Apple SD Gothic Neo)·윈도우(맑은 고딕)·
#       안드로이드(Noto)가 **기기마다 다른 글자**를 그린다. 들고 있어야 같아진다.
#   한글 글꼴은 유니코드 구간별로 수십 조각으로 쪼개져 나오고, 브라우저는 화면에 실제로
#   뜬 글자가 든 조각만 받는다 — 통짜 한 덩이(수 MB)보다 이쪽이 훨씬 가볍다.
#
#   카드 프로젝트의 같은 이름 스크립트에서 가져왔다 — 글꼴 목록만 이 여행의 것이다.
#   ⚠ 폴더 이름에 **글꼴 버전**(구글 URL 의 /s/<name>/v21/)을 박는다. 파일 이름은 받는
#     차례로 다시 매기므로, 구글이 조각 순서를 바꾸면 같은 이름에 다른 내용이 들어갈 수
#     있다 — /fonts 는 immutable 1년이라 그러면 폰이 1년간 옛 조각을 쓴다.
#     버전이 오르면 폴더째 URL 이 달라지므로 그 구멍이 막힌다.
import os, re, sys, urllib.request

ROOT = r"D:\CGJ\git\trip"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")

# (CSS family 질의, 저장 폴더/파일 앞가지, CSS font-family 이름, 설명)
FAMILIES = [
    ("Gowun+Batang:wght@400;700",         "gowun",  "Gowun Batang",     "세리프 — 제목·장소 이름"),
    ("IBM+Plex+Sans+KR:wght@400;500;600", "plexkr", "IBM Plex Sans KR", "본문 — 한글·라틴"),
    ("Noto+Serif+SC:wght@400;600",        "notosc", "Noto Serif SC",    "한자 — 중문 이름"),
]

def get(url, binary=False):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read() if binary else r.read().decode("utf-8")

def pull(query, slug, family):
    css = get("https://fonts.googleapis.com/css2?family=%s&display=swap" % query)
    m = re.search(r"/s/[a-z0-9]+/(v\d+)/", css)
    ver = m.group(1) if m else "v1"
    out = os.path.join(ROOT, "fonts", "%s-%s" % (slug, ver))
    os.makedirs(out, exist_ok=True)
    faces = re.findall(r"@font-face\s*\{(.*?)\}", css, re.S)
    rules, total = [], 0
    for f in faces:
        url = re.search(r"url\((https://[^)]+)\)", f).group(1)
        rng = re.search(r"unicode-range:\s*([^;]+);", f).group(1).strip()
        wt  = re.search(r"font-weight:\s*([^;]+);", f)
        wt  = wt.group(1).strip() if wt else "400"
        # 구글이 주는 파일명은 조각마다 해시가 달라 그대로 쓰기엔 안 읽힌다 —
        #   **CSS 에 나온 차례**로 번호를 다시 매긴다(다시 받아도 같은 이름이 된다).
        name = "%s-%03d.woff2" % (slug, len(rules))
        path = os.path.join(out, name)
        if not os.path.exists(path):
            data = get(url, binary=True)
            if data[:4] != b"wOF2":
                sys.exit("not a woff2: " + url)
            open(path, "wb").write(data)
        total += os.path.getsize(path)
        rules.append((name, wt, rng, os.path.basename(out)))
    return ver, rules, total

head = [
"/* 화면 글꼴 — 저장소 안에 둔다(손으로 고치지 말 것; tools/fetch_fonts.py 가 다시 쓴다).",
"   ★CSP 가 font-src 'self' 라 구글 폰트 CDN 은 차단된다 — 그래서 들고 있다.",
"   ★--body 가 시스템 글꼴이면 iOS·윈도우·안드로이드가 기기마다 다른 글자를 그린다.",
"   ★조각이 많은 건 낭비가 아니라 절약이다: 브라우저는 화면에 실제로 뜬 글자가 든",
"     조각만 받는다. 한글 통짜 한 덩이는 수 MB 다(실측: 한 화면이 받는 건 10개 안쪽).",
"   ★woff2 URL 에 ?v 를 안 붙인다. 대신 **폴더 이름이 글꼴 버전**이다(hahmlet-v21).",
"   라이선스: 전부 SIL Open Font License 1.1 */",
]
body, report = [], []
for query, slug, family, note in FAMILIES:
    ver, rules, total = pull(query, slug, family)
    body.append("\n/* %s — %s (%s) · %d조각 · %.0fKB */" % (family, note, ver, len(rules), total/1024))
    for name, wt, rng, folder in rules:
        body.append(
            '@font-face{font-family:"%s";font-style:normal;font-weight:%s;font-display:swap;'
            'src:url("../fonts/%s/%s") format("woff2");unicode-range:%s}'
            % (family, wt, folder, name, rng))
    report.append("%-18s %s · %3d조각 · %6.0fKB" % (family, ver, len(rules), total/1024))

open(os.path.join(ROOT, "css", "webfonts.css"), "w", encoding="utf-8", newline="").write(
    "\n".join(head) + "\n" + "\n".join(body) + "\n")
print("\n".join(report))
