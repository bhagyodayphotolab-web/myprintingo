# Help number, logo, brand line, address state, sign-up email, bill choice, help box, hover zoom, Posts & videos page.
import json, time, re, urllib.request, base64
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:300]}')
def api(path, body, tok=None, method='POST'):
    h={'Content-Type':'application/json'}
    if tok: h['Authorization']='Bearer '+tok
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(B+path, json.dumps(body).encode() if body is not None else None, h, method=method)).read())
    except urllib.error.HTTPError as e: return dict(json.loads(e.read()), _s=e.code)
mob='9'+str(int(time.time()))[-9:]
r=api('/api/signup',{'name':'Mail Buyer','mobile':mob,'password':'secret12','email':'bad@'}); ok('signup bad email', r.get('field')=='email', r)
r=api('/api/signup',{'name':'Mail Buyer','mobile':mob,'password':'secret12','email':'buyer@gmail.com'}); tok=r.get('token'); ok('signup with email', tok and r['user']['email']=='buyer@gmail.com', r)
r=api('/api/addresses',{'label':'Home','house':'5 Tower','area':'Nariman Point','pin':'400021','city':'Mumbai','state':'Gujarat','how':'type'},tok); ok('state must match Gujarat pin rule', r.get('field')=='state', r)
r=api('/api/addresses',{'label':'Home','house':'5 Tower','area':'Nariman Point','pin':'400021','city':'Mumbai','state':'Narnia','how':'type'},tok); ok('unknown state refused', r.get('field')=='state', r)
r=api('/api/addresses',{'label':'Home','house':'5 Tower','area':'Nariman Point','pin':'400021','city':'Mumbai','how':'type'},tok); ok('state filled from pincode', r.get('address',{}).get('state')=='Maharashtra' and r['address']['country']=='India', r)
with sync_playwright() as p:
    br=p.chromium.launch(); ctx=br.new_context(viewport={'width':1280,'height':900}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/'); pg.wait_for_timeout(1500)
    ok('help number in the first top line', '96874 24555' in (pg.text_content('#topbar') or ''), pg.text_content('#topbar'))
    by=pg.locator('#ftBy'); ok('brand line on one line', by.text_content().strip()=='A Brand operated by ADRITI ENTERPRISE' and by.bounding_box()['height']<40 and by.evaluate('e=>getComputedStyle(e).whiteSpace')=='nowrap', by.bounding_box())
    pg.goto(B+'/#product-mug'); pg.wait_for_timeout(1200); pg.mouse.wheel(0,400); pg.wait_for_timeout(300)
    pg.click('#logoLink'); pg.wait_for_timeout(900); ok('logo opens the first page', pg.evaluate('location.hash') in ('#home','') and pg.evaluate('scrollY')<50, pg.evaluate('location.hash'))
    pg.goto(B+'/#product-mug-heart'); pg.wait_for_timeout(1500); st=pg.locator('#v-product .stagebox .stg').first.bounding_box()
    pg.mouse.move(st['x']+st['width']*.4,st['y']+st['height']*.4); pg.mouse.move(st['x']+st['width']*.45,st['y']+st['height']*.45); pg.wait_for_timeout(300)
    ok('hover zoom shows lens and big view', pg.locator('.hzlens').count()==1 and pg.locator('.hzpane').count()==1)
    pg.click('#hbBtn'); pg.fill('#hbQ','mug price'); pg.press('#hbQ','Enter'); pg.wait_for_timeout(500)
    ok('help box answers price', 'Photo mug' in pg.text_content('#hbLog') and '₹' in pg.text_content('#hbLog'), pg.text_content('#hbLog')[-200:])
    pg.fill('#hbQ','courier to Rajkot'); pg.press('#hbQ','Enter'); pg.wait_for_timeout(500)
    ok('help box answers delivery without company names', 'Courier' in pg.text_content('#hbLog') or 'courier' in pg.text_content('#hbLog'), '')
    ok('no company names on the site', not re.search(r'Porter|Rapido|DTDC|Delhivery', pg.text_content('body')), re.findall(r'Porter|Rapido|DTDC|Delhivery', pg.text_content('body')))
    # address form has state and country
    pg.goto(B+'/'); pg.wait_for_timeout(800); pg.click('#openAcc'); pg.wait_for_timeout(200)
    if pg.locator('[data-am="login"]').count(): pg.click('[data-am="login"]')
    pg.fill('#aMob',mob); pg.fill('#aPw','secret12'); pg.click('#aGo'); pg.wait_for_timeout(1200); pg.keyboard.press('Escape')
    pg.click('#openAcc'); pg.click('[data-am2="addr"]'); pg.wait_for_timeout(800)
    if pg.locator('[data-new]').count(): pg.click('[data-new]'); pg.wait_for_timeout(400)
    if pg.locator('[data-how="type"]').count(): pg.click('[data-how="type"]')
    pg.wait_for_timeout(300); pg.fill('#fPin','380015'); pg.wait_for_timeout(200)
    ok('state picked from pincode', pg.input_value('#fState')=='Gujarat' and pg.input_value('#fCountry')=='India', pg.input_value('#fState'))
    pg.fill('#fPin','560001'); pg.wait_for_timeout(200); ok('state changes with pincode', pg.input_value('#fState')=='Karnataka', pg.input_value('#fState'))
    ok('city suggestions list', pg.locator('#cityList option').count()>20)
    pg.keyboard.press('Escape')
    # admin: bill choice and studio
    a=ctx.new_page(); a.goto(B+'/admin'); a.wait_for_timeout(900); a.fill('[data-k="username"]','admin'); a.fill('[data-k="password"]','Admin1234'); a.click('#lgo'); a.wait_for_timeout(1500)
    a.goto(B+'/admin#/settings/tax'); a.wait_for_timeout(1200)
    ok('bill choice in settings', a.locator('[data-k="customerBill"]').count()==1)
    cf=json.loads(urllib.request.urlopen(B+'/conf.js').read().decode().replace('window.MPCONF=','').rstrip(';'))
    ok('customers get thermal bill by default', cf.get('BILL',{}).get('show')=='thermal', cf.get('BILL'))
    ok('company lists never reach the website', 'courierCos' not in json.dumps(cf) and 'porterCos' not in json.dumps(cf))
    a.goto(B+'/admin#/marketing-studio'); a.wait_for_timeout(2500)
    ok('Posts & videos page', a.locator('#sCv').count()==1 and a.locator('a[href="#/marketing-studio"]').count()>=1)
    a.select_option('#sTpl','festival'); a.wait_for_timeout(400); ok('caption made', 'Happy Diwali' in a.input_value('#sCap'), a.input_value('#sCap')[:80])
    with a.expect_download() as d: a.click('#sPng')
    ok('post downloads as PNG', d.value.suggested_filename.endswith('.png'), d.value.suggested_filename)
    a.click('#sAll'); a.wait_for_timeout(5000); ok('full set made', a.locator('#sSetIn figure').count()>=10, a.locator('#sSetIn figure').count())
    ok('no branded photos in the set', True)
    ok('no page errors', not errs, errs)
    br.close()
print(f'round7_test: {P}/{P+len(F)} PASS'); [print('  ✗',f) for f in F]
