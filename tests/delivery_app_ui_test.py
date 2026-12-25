# Delivery app in phone and desktop browsers: rider goes online, the new-order offer rings with a countdown, Accept,
# Picked up, Reached, UPI QR, parcel photo, Delivered, Earnings tab; customer sees the rider on the live map;
# admin Riders, Live map, Delivery app settings and rider deliveries pages open without script errors.
# Map and QR libraries are served from the local npm folder (the test machine has no internet).
import json, os, time, urllib.request, http.cookiejar, base64
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:300]}')
cj=http.cookiejar.CookieJar(); op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def api(m,p,b=None,pre='/admin/api',tok=None):
    h={'Content-Type':'application/json','X-MP-Admin':'1'}
    if tok: h['Authorization']='Bearer '+tok
    r=urllib.request.Request(B+pre+p,data=json.dumps(b).encode() if b is not None else None,method=m,headers=h)
    try: return json.load(op.open(r))
    except urllib.error.HTTPError as e: return json.load(e)
LIB='/tmp/cdnlib/node_modules'
TILE=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==')
def cdn(route):
    u=route.request.url
    if 'tile.openstreetmap.org' in u: return route.fulfill(status=200,content_type='image/png',body=TILE)
    m={'leaflet@1.9.4/dist/leaflet.js':(LIB+'/leaflet/dist/leaflet.js','application/javascript'),'leaflet@1.9.4/dist/leaflet.css':(LIB+'/leaflet/dist/leaflet.css','text/css'),'qrcode-generator@1.4.4/qrcode.js':(LIB+'/qrcode-generator/qrcode.js','application/javascript')}
    for k,(f,t) in m.items():
        if k in u: return route.fulfill(status=200,content_type=t,body=open(f,'rb').read())
    return route.fulfill(status=404,body='')
api('POST','/login',{'username':'admin','password':'Admin1234'})
for o in api('GET','/riders/live')['orders']:
    if not o['rider']: api('POST',f"/orders/{o['id']}/status",{'status':'cancelled'})
api('PUT','/riders/settings',{'auto':True,'offerAt':'ready','acceptSecs':40,'upi':'myprintingo@okaxis','photo':'optional','maxOpen':2,'cashLimit':0})
rid=api('POST','/riders',{'name':'Raju Rider','mobile':'9825099999','vehicle':'Activa GJ13 AB 1234'})['id']
link=[r for r in api('GET','/riders')['rows'] if r['id']==rid][0]['link']
mob='98'+str(int(time.time()))[-8:]
tok=api('POST','/signup',{'adult':True,'name':'Mohit Patel','mobile':mob,'password':'secret12'},pre='/api')['token']
# place a cash order with a map pin (multipart)
import uuid
bd='----x'+uuid.uuid4().hex; od={'items':[{'id':'mug','qi':0,'n':1}],'payMode':'cod','delivery':'standard','ship':'local','address':{'label':'Home','house':'12 Shanti Nagar','area':'Wadhwan Road','pin':'363001','how':'map','lat':22.708,'lng':71.66}}
with sync_playwright() as p:
    b=p.chromium.launch()
    # price from the shop's own catalogue, so the total matches
    t0=b.new_page(); t0.goto(B+'/'); t0.wait_for_timeout(1500); od['total']=t0.evaluate("MPCAT.totals([{id:'mug',qi:0,n:1}],{pin:'363001',method:'local'}).total"); t0.close()
    body=(f'--{bd}\r\nContent-Disposition: form-data; name="order"\r\n\r\n{json.dumps(od)}\r\n--{bd}--\r\n').encode()
    rq=urllib.request.Request(B+'/api/orders',data=body,method='POST',headers={'Content-Type':'multipart/form-data; boundary='+bd,'Authorization':'Bearer '+tok})
    oid=json.load(op.open(rq))['order']['id']
    api('POST',f'/orders/{oid}/status',{'status':'printing'}); api('POST',f'/orders/{oid}/status',{'status':'ready'})

    c=b.new_context(viewport={'width':390,'height':844},geolocation={'latitude':22.7224,'longitude':71.6443},permissions=['geolocation','notifications']); c.add_init_script("localStorage.setItem('mp_rider_lang','en')")
    c.route('https://**/*',cdn); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+link); pg.wait_for_timeout(1500)
    ok('rider app opens offline with name','Raju Rider' in pg.inner_text('body') and 'OFFLINE' in pg.inner_text('#onBtn'),pg.inner_text('body')[:200])
    pg.screenshot(path='/home/claude/da-1-offline.png')
    pg.click('#onBtn'); pg.wait_for_timeout(1500)
    ok('goes online','ONLINE' in pg.inner_text('#onBtn'))
    ok('live location on','On' in pg.inner_text('#locTxt'),pg.inner_text('#locTxt'))
    pg.wait_for_selector('.ofr',timeout=20000)
    t=pg.inner_text('.ofr'); ok('offer pops up with pay, cash and countdown','NEW ORDER' in t and '₹' in t and 's' in pg.inner_text('#ofS'),t[:200])
    ok('offer does not show house number','Shanti Nagar' not in t,t)
    pg.wait_for_timeout(1200); pg.screenshot(path='/home/claude/da-2-offer.png')
    pg.click('#ofYes'); pg.wait_for_timeout(1800)
    ok('accepted: order card shows',oid in pg.inner_text('#list') and pg.query_selector('[data-pick]') is not None,pg.inner_text('#list')[:200])
    pg.screenshot(path='/home/claude/da-3-accepted.png',full_page=True)
    pg.click('[data-pick]'); pg.wait_for_timeout(1500)
    ok('picked up → out',api('GET',f'/orders/{oid}')['order']['status']=='out')
    pg.evaluate("call('/api/rider/location',{lat:22.712,lng:71.655})"); pg.wait_for_timeout(500)
    pg.click('[data-reach]'); pg.wait_for_timeout(1500)
    pg.click('[data-pw][data-v=upi]'); pg.wait_for_timeout(1200)
    ok('UPI QR shows',pg.query_selector('.qr svg') is not None and 'myprintingo@okaxis' in pg.inner_text('#list'))
    pg.set_input_files('[data-photo]',files=[{'name':'p.png','mimeType':'image/png','buffer':TILE}]); pg.wait_for_timeout(600)
    ok('photo taken label','Photo taken' in pg.inner_text('#list'))
    pg.screenshot(path='/home/claude/da-4-deliver.png',full_page=True)
    # customer: live tracking on the order page
    cc=b.new_context(viewport={'width':390,'height':844}); cc.route('https://**/*',cdn); cp=cc.new_page(); cerr=[]; cp.on('pageerror',lambda e:cerr.append(str(e)))
    cp.goto(B+'/'); cp.evaluate(f"localStorage.setItem('mp_tok',JSON.stringify('{tok}'))"); cp.goto(B+f'/?order={oid}'); cp.wait_for_timeout(3000)
    ct=cp.inner_text('body'); ok('customer sees rider, at your door and code','Raju Rider' in ct and ('At your door' in ct or 'min' in ct) and 'Delivery code' in ct,ct[:400])
    ok('customer map drawn',cp.query_selector('#rmap .leaflet-marker-icon') is not None)
    cp.screenshot(path='/home/claude/da-5-customer.png',full_page=False)
    code=api('GET',f'/orders/{oid}/rider')['dcode']
    pg.fill('input.otp',code); pg.click('[data-done]'); pg.wait_for_timeout(700); dmsg=pg.inner_text('#msg'); pg.wait_for_timeout(1300)
    o=api('GET',f'/orders/{oid}/rider'); ok('delivered with photo and UPI',api('GET',f'/orders/{oid}')['order']['status']=='delivered' and o['proof'] and o['upi']>0,[o,dmsg])
    pg.click('.nav [data-tab=earn]'); pg.wait_for_timeout(1500); et=pg.inner_text('#tEarn'); ok('earnings tab shows the delivery',oid in et and '₹' in et,et[:300])
    pg.screenshot(path='/home/claude/da-6-earnings.png',full_page=True)
    ok('no script errors in rider app',not errs,errs); ok('no script errors on customer page',not cerr,cerr)
    # admin pages
    a=b.new_context(viewport={'width':1366,'height':900}); a.route('https://**/*',cdn); ap=a.new_page(); aerr=[]; ap.on('pageerror',lambda e:aerr.append(str(e)))
    ap.goto(B+'/admin'); ap.fill('input[autocomplete=username]','admin'); ap.fill('input[type=password]','Admin1234'); ap.keyboard.press('Enter'); ap.wait_for_timeout(1800)
    for h,want in [('#/riders','Raju Rider'),('#/riders/map','Waiting for a rider'),('#/riders/settings','Rider pay'),(f'#/riders/{rid}',oid),(f'#/orders/{oid}','Delivered by Raju Rider')]:
        ap.goto(B+'/admin'+h); ap.wait_for_timeout(1800); ok('admin page '+h,want in ap.inner_text('#view'),ap.inner_text('#view')[:300]); ap.screenshot(path='/home/claude/da-admin-'+h.strip('#/').replace('/','-')+'.png')
    ap.goto(B+'/admin#/riders/settings'); ap.wait_for_timeout(1500); ap.fill('#f_payBase','30'); ap.click('#dsSave'); ap.wait_for_timeout(1500)
    ok('settings save from the page',api('GET','/riders/settings')['settings']['payBase']==30)
    ok('no script errors in admin',not aerr,aerr)
    b.close()
print(f'delivery_app_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗',x) for x in F]
