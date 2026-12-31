# Tạo docs/huong-dan.html (trang hướng dẫn để gửi link) từ mục Hướng dẫn trong app/assets/index.html. build-web.sh gọi tệp này.
import re
s=open('app/assets/index.html',encoding='utf-8').read();g=s[s.index('<main id="vHd"'):];g=g[:g.index('</main>')]
one=lambda p:re.search(p,g,re.S)[1]
steps=one(r'<ul class="buoc"[^>]*>(.*?)</ul>');n=steps.count('<li>')
prep=one(r'<h3>Chuẩn bị</h3>(<ol>.*?</ol>)').replace('Cho phép dùng camera khi được hỏi.','Mở <a href="./">Chụp Seri Lào Cai</a> trên điện thoại, cho phép dùng camera khi được hỏi.')
intro=one(r'<h2>Hướng dẫn chụp seri thiết bị</h2>(<p>.*?</p>)')
tem=''.join(re.findall(r'<section class="panel hd">(<h3>[^<]*</h3><p>.*?</p><figure><img.*?</figure>)</section>',g,re.S))
tem=''.join(f'<article>{x}</article>' for x in re.findall(r'<h3>.*?</figure>',tem,re.S));assert tem.count('<article>')>=3 and n>5
khac=one(r'<h3>Laptop, switch và thiết bị khác</h3>(<p>.*?</p>)');loi=one(r'<h3>Khi không chụp được</h3>(<dl>.*?</dl>)')
loi=re.sub(r'(<dt>.*?</dd>)',r'<div>\1</div>',loi,flags=re.S)
U='https://laocai-cds.github.io/chup-seri/'
open('docs/huong-dan.html','w',encoding='utf-8').write(f'''<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hướng dẫn chụp seri thiết bị</title>
<meta name="description" content="{n} bước chụp seri bằng hình ảnh, cách chọn đúng số trên tem máy bàn, máy in, máy scan."><meta property="og:type" content="article"><meta property="og:locale" content="vi_VN"><meta property="og:site_name" content="Chụp Seri Lào Cai"><meta property="og:title" content="Hướng dẫn chụp seri thiết bị"><meta property="og:description" content="{n} bước bằng hình ảnh, cách chọn đúng số trên tem."><meta property="og:url" content="{U}huong-dan.html"><meta property="og:image" content="{U}chia-se-huong-dan.jpg?v=2"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#6e1220"><link rel="icon" href="icons/192.png">
<style>
:root{{--red:#9b1c2e;--deep:#6e1220;--gold:#f2b632;--xl:#1e7b45;--ink:#1b1f24;--mut:#5a636d;--line:#dfe3e7;--bg:#f2f3f5}}
*{{box-sizing:border-box}}html{{scroll-behavior:smooth;scroll-padding-top:64px;-webkit-text-size-adjust:100%}}body{{margin:0;font:17px/1.5 Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--bg)}}
.w{{max-width:1080px;margin:auto;padding:0 16px}}header{{background:linear-gradient(100deg,var(--deep),var(--red));color:#fff;padding:26px 0 24px;border-bottom:4px solid var(--gold)}}
.nh{{display:flex;align-items:center;gap:10px;font-weight:600}}.nh img{{width:40px;height:40px;border-radius:9px}}h1{{font-size:clamp(27px,6vw,40px);line-height:1.2;margin:14px 0 8px;text-wrap:balance}}header p{{margin:0;max-width:62ch;color:#ffe9e6}}header p b{{color:#fff}}
.cta{{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 24px;border-radius:12px;background:var(--gold);color:#3a1a00;font-weight:700;text-decoration:none;margin-top:18px}}
nav{{position:sticky;top:0;z-index:2;background:#fff;box-shadow:0 1px 0 var(--line)}}nav .w{{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none}}nav a{{flex:none;padding:13px 10px;color:var(--red);font-weight:600;font-size:15.5px;text-decoration:none;white-space:nowrap}}
section{{padding:26px 0 4px}}h2{{font-size:24px;line-height:1.25;color:var(--red);margin:0 0 4px}}.phu{{margin:0 0 14px;color:var(--mut)}}ol{{margin:6px 0 0;padding-left:24px}}ol li{{margin:5px 0}}a{{color:var(--red)}}
.buoc{{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr;gap:16px}}.buoc li,article,dl div,.the{{background:#fff;border-radius:16px;padding:16px;box-shadow:0 1px 2px rgba(27,31,36,.06),0 4px 14px rgba(27,31,36,.06)}}.buoc li{{display:flex;flex-direction:column}}
.buoc p{{display:flex;align-items:center;gap:11px;margin:0 0 12px;line-height:1.35}}.buoc i{{flex:none;width:36px;height:36px;border-radius:50%;background:var(--red);color:#fff;font:700 18px/36px Roboto,system-ui,sans-serif;text-align:center}}.buoc img{{display:block;width:100%;max-width:310px;height:auto;margin:auto auto 0;border:1px solid var(--line);border-radius:14px}}
.tem{{display:grid;gap:16px}}article h3{{margin:0 0 4px;font-size:19px}}article p{{margin:0 0 10px}}figure{{margin:0}}figure img{{display:block;width:100%;height:auto;border-radius:10px}}figcaption{{margin-top:8px;color:var(--mut);font-size:15.5px}}.mono{{font-family:ui-monospace,Consolas,monospace}}.the{{margin-top:16px}}.the p{{margin:0}}
dl{{margin:0;display:grid;gap:12px}}dt{{font-weight:700}}dd{{margin:2px 0 0}}footer{{margin-top:34px;padding:22px 0 30px;background:var(--deep);color:#ffe9e6;font-size:15.5px;text-align:center}}footer a{{color:#fff}}footer .cta{{color:#3a1a00;margin:0 0 16px}}footer p{{margin:0}}
@media(min-width:620px){{.buoc{{grid-template-columns:1fr 1fr}}dl{{grid-template-columns:1fr 1fr}}}}@media(min-width:900px){{.buoc,.tem{{grid-template-columns:repeat(3,1fr)}}.tem{{align-items:start}}.buoc p{{min-height:50px}}}}
@media print{{nav,.cta{{display:none}}.buoc{{grid-template-columns:repeat(4,1fr)}}.buoc li,article{{break-inside:avoid;box-shadow:none}}}}@media(prefers-reduced-motion:reduce){{html{{scroll-behavior:auto}}}}
</style></head><body>
<header><div class="w"><div class="nh"><img src="icon.png" alt="">Chụp Seri Lào Cai</div><h1>Hướng dẫn chụp seri thiết bị</h1>{intro}<a class="cta" href="./">Mở Chụp Seri</a></div></header>
<nav aria-label="Mục lục"><div class="w"><a href="#buoc">{n} bước chụp</a><a href="#tem">Lấy số nào</a><a href="#loi">Không chụp được</a></div></nav>
<main class="w">
<section><h2>Chuẩn bị</h2>{prep}</section>
<section id="buoc"><h2>{n} bước chụp</h2><p class="phu">Chỗ khoanh đỏ là chỗ cần chạm hoặc cần nhìn.</p><ul class="buoc">{steps}</ul></section>
<section id="tem"><h2>Lấy số nào trên tem</h2><p class="phu">Khung xanh là số cần lấy, khung đỏ là số không lấy. Các số cuối trong ảnh mẫu đã che bằng chữ X.</p><div class="tem">{tem}</div><div class="the"><p><b>Laptop, switch và thiết bị khác</b></p>{khac}</div></section>
<section id="loi"><h2>Khi không chụp được</h2>{loi}</section>
</main>
<footer><div class="w"><a class="cta" href="./">Mở Chụp Seri</a><p>Cần hỗ trợ: Mr.Dũng, <a href="tel:0826066007">0826 066 007</a><br>Phòng CĐS-CY VPTU Lào Cai</p></div></footer>
</body></html>
''')
