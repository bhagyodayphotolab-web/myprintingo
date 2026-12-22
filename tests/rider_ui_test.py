# Rider app end to end in a phone browser: admin adds a rider and gives an order, the rider opens the link,
# sees the order, taps Picked up, types the customer's delivery code, Delivered; admin sees delivered + cash.
import json, urllib.request, http.cookiejar
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:200]}')
cj=http.cookiejar.CookieJar(); op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def api(m,p,b=None):
    r=urllib.request.Request(B+'/admin/api'+p,data=json.dumps(b).encode() if b is not None else None,method=m,headers={'Content-Type':'application/json','X-MP-Admin':'1'})
    try: return json.load(op.open(r))
    except urllib.error.HTTPError as e: return json.load(e)
api('POST','/login',{'username':'admin','password':'Admin1234'})
rid=api('POST','/riders',{'name':'Raju Rider','mobile':'9825012345','vehicle':'Activa'}); ok('rider added',rid.get('id'),rid)
rows=api('GET','/riders')['rows']; link=[r for r in rows if r['name']=='Raju Rider'][0]['link']
o=[x for x in api('GET','/orders?status=confirmed&per=50')['rows'] if x['delivery']!='pickup' and not x.get('shipBy') in ('courier',)][0]
g=api('POST',f"/orders/{o['id']}/rider",{'rider':rid['id']}); ok('order given to rider, code made',g.get('ok') and len(g.get('dcode',''))==4,g)
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844},geolocation={'latitude':22.72,'longitude':71.64},permissions=['geolocation']); c.add_init_script("localStorage.setItem('mp_rider_lang','en')"); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+link); pg.wait_for_timeout(1800); t=pg.inner_text('body')
    ok('rider app opens with name and order','Raju Rider' in t and o['id'] in t,t[:300])
    pg.screenshot(path='/home/claude/rider-app.png',full_page=True)
    pg.click('[data-pick]'); pg.wait_for_timeout(1200)
    ok('picked up → order out for delivery',api('GET',f"/orders/{o['id']}")['order']['status']=='out')
    pg.fill('input.otp','0000'); pg.click('[data-done]'); pg.wait_for_timeout(500); ok('must say cash or UPI first','cash or upi' in pg.inner_text('body').lower()); pg.click('[data-pw][data-v=cash]'); pg.click('[data-done]'); pg.wait_for_timeout(1000); ok('wrong code refused','not correct' in pg.inner_text('body').lower() or api('GET',f"/orders/{o['id']}")['order']['status']=='out')
    pg.fill('input.otp',g['dcode']); pg.click('[data-done]'); pg.wait_for_timeout(1500)
    ok('delivered with the right code',api('GET',f"/orders/{o['id']}")['order']['status']=='delivered')
    r=[x for x in api('GET','/riders')['rows'] if x['name']=='Raju Rider'][0]; ok('admin sees delivered today and cash',r['today']>=1 and r['cash']>0,r)
    cr=api('POST',f"/riders/{rid['id']}/cash-received"); ok('cash handed over',cr.get('ok'),cr)
    pg.goto(B+'/rider.html?k=wrongwrongwrongwrongwrong'); pg.wait_for_timeout(1200); ok('wrong link refused','not valid' in pg.inner_text('body').lower(),pg.inner_text('body')[:150])
    ok('no script errors',not errs,errs); b.close()
print(f'rider_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗',x) for x in F]
