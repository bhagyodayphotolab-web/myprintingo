# Card page on the real server: sign-in hand-off, card saved, unlocked after admin marks paid, admin edit. Usage: python3 besnu_ui_test.py
import re, json, os, urllib.request
from playwright.sync_api import sync_playwright
NM='/home/claude/besnu/node_modules'; B='http://localhost:3922'
def route(r):
    u=r.request.url
    m=re.match(r'https://cdn\.jsdelivr\.net/npm/(@fontsource/[^@/]+)@\d+/(.+)',u)
    if m:
        f=os.path.join(NM,m.group(1),m.group(2))
        if os.path.exists(f): return r.fulfill(path=f, content_type='text/css' if f.endswith('.css') else 'font/woff2')
    m=re.match(r'https://cdn\.jsdelivr\.net/npm/(@fontsource/[^/]+)/(.+)',u)
    if m:
        f=os.path.join(NM,re.sub(r'@\d+$','',m.group(1)),m.group(2))
        if os.path.exists(f): return r.fulfill(path=f)
    if 'jspdf' in u: return r.fulfill(path=NM+'/jspdf/dist/jspdf.umd.min.js', content_type='application/javascript')
    return r.abort()
def api(m,p,b=None,tok=None):
    h={'Content-Type':'application/json'}
    if tok: h['Authorization']='Bearer '+tok
    req=urllib.request.Request(B+p,data=json.dumps(b).encode() if b is not None else None,headers=h,method=m)
    try: return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e: return json.loads(e.read())
P=0;F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:200]}')
import time
mob='7'+str(int(time.time()))[-9:]; tok=api('POST','/api/signup',{'adult':True,'name':'UI Buyer','mobile':mob,'password':'secret12'})['token']
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1300,'height':900},accept_downloads=True); ctx.route(re.compile(r'https://(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|checkout\.razorpay\.com)/.*'),route)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto(B+'/besnu.html'); pg.wait_for_timeout(2500)
    ok('server mode', pg.evaluate('CFG.mode')=='server' and pg.evaluate('CFG.price')==49)
    ok('22 designs shown', pg.locator('.gal [data-pick]').count()==22)
    pg.click('.gal [data-pick="0"]'); pg.wait_for_timeout(500)
    pg.fill('#i_name','કાંતિલાલ મોહનલાલ શાહ'); pg.wait_for_timeout(200)
    pg.click('#pAdd'); pg.set_input_files('#pFile','/tmp/exin/white.jpg'); pg.wait_for_timeout(600)
    pg.click('main [data-go="fin"]'); pg.wait_for_timeout(300); pg.click('main [data-go="dl"]'); pg.wait_for_timeout(500)
    ok('locked with watermark', pg.evaluate('unlocked()')==False and pg.locator('#payBtn').count()==1 and pg.locator('#dPng').is_visible()==False)
    pg.click('#payBtn'); pg.wait_for_url(re.compile(r'login=besnu|/\?'),timeout=8000); pg.wait_for_timeout(1200)
    ok('sends to sign in first', pg.locator('#acc.open').count()==1, pg.url)
    # sign in by putting the token in (the sign-in form itself is tested elsewhere)
    pg.evaluate(f"localStorage.setItem('mp_tok',JSON.stringify('{tok}'))"); pg.goto(B+'/besnu.html?go=dl'); pg.wait_for_timeout(2500)
    ok('photo kept after sign-in', pg.evaluate('!!PH.img'))
    ok('name kept after sign-in', pg.evaluate('D.name')=='કાંતિલાલ મોહનલાલ શાહ')
    pg.click('#payBtn'); pg.wait_for_timeout(2500)
    cid=pg.evaluate('CARD&&CARD.id'); ok('card saved on server', bool(cid) and cid.startswith('BES-'), cid)
    ok('still locked (not paid)', pg.evaluate('unlocked()')==False)
    # admin marks it paid
    ar=ctx.request.post(B+'/admin/api/login',data={'username':'admin','password':'Admin1234'},headers={'X-MP-Admin':'1'}); ok('admin login', ar.ok)
    ar=ctx.request.post(B+f'/admin/api/besnu/cards/{cid}/status',data={'status':'paid'},headers={'X-MP-Admin':'1'}); ok('admin marks paid', ar.ok, ar.text())
    pg.goto(B+f'/besnu.html?card={cid}'); pg.wait_for_timeout(2800)
    ok('unlocked after payment', pg.evaluate('unlocked()')==True and pg.locator('#dPng').is_visible())
    with pg.expect_download(timeout=60000) as d: pg.click('#dPng')
    from PIL import Image; im=Image.open(d.value.path()); ok('clean HD download', im.size==(1440,2560), im.size)
    ok('my cards list', pg.locator('#myCards li').count()>=1)
    pg.click('main [data-go="ed"]'); pg.wait_for_timeout(400); pg.fill('#i_name','બીજા વ્યક્તિ'); pg.wait_for_timeout(300)
    ok('other name = locked again', pg.evaluate('unlocked()')==False)
    # admin opens and edits the card
    ad=ctx.new_page(); ad.route(re.compile(r'https://(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)/.*'),route); ad.on('pageerror',lambda e:errs.append(str(e)))
    ad.goto(B+f'/besnu.html?admin={cid}'); ad.wait_for_timeout(3000)
    ok('admin opens customer card', ad.evaluate('ADMIN')==cid and ad.evaluate('D.name')=='કાંતિલાલ મોહનલાલ શાહ' and ad.evaluate('!!PH.img'))
    ad.fill('textarea[data-k=place]','સમાજની વાડી, રતનપર'); ad.wait_for_timeout(200); ad.click('#adSave'); ad.wait_for_timeout(1200)
    ar=ctx.request.get(B+f'/admin/api/besnu/cards/{cid}'); ok('admin change saved', ar.json()['card']['data']['D']['place']=='સમાજની વાડી, રતનપર', ar.text()[:200])
    # admin page
    ad.goto(B+'/admin/#/besnu'); ad.wait_for_timeout(2000); ok('admin page lists the card', ad.locator(f'text={cid}').count()>=1)
    ad.screenshot(path='/tmp/besnu_admin.png',full_page=True)
    # home banner
    hp=ctx.new_page(); hp.goto(B+'/'); hp.wait_for_timeout(2500); ok('home has card banner', hp.locator('a.nhbn[href="besnu.html"]').count()==1)
    ok('no page errors', not errs, errs[:3]); b.close()
print(f'besnu_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗',f) for f in F]
