# Rider app first screens in a phone browser: choose language, welcome, join in 4 steps (SMS code, photo, vehicle and
# documents, UPI and rules), waiting screen, admin approves on the Applications page, the app opens by itself,
# language change in Profile, and login on a new phone. Usage: python3 rider_join_ui_test.py
import json, time, re, urllib.request, http.cookiejar, base64
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; LOG='/tmp/mpt3/log.txt'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:300]}')
cj=http.cookiejar.CookieJar(); op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def api(m,p,b=None):
    r=urllib.request.Request(B+'/admin/api'+p,data=json.dumps(b).encode() if b is not None else None,method=m,headers={'Content-Type':'application/json','X-MP-Admin':'1'})
    try: return json.load(op.open(r))
    except urllib.error.HTTPError as e: return json.load(e)
def code(m):
    for _ in range(30):
        L=[x for x in open(LOG).read().split('\n') if f'OTP for {m}:' in x]
        if L: return L[-1].split(': ')[-1].strip()
        time.sleep(.2)
    return ''
PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
img=lambda n:[{'name':n+'.png','mimeType':'image/png','buffer':PNG}]
api('POST','/login',{'username':'admin','password':'Admin1234'})
mob='97'+str(int(time.time()))[-8:]
with sync_playwright() as p:
    b=p.chromium.launch()
    c=b.new_context(viewport={'width':390,'height':844}); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/rider.html'); pg.wait_for_timeout(800)
    t=pg.inner_text('body'); ok('language screen first, in all three',all(x in t for x in ['ગુજરાતી','हिंदी','English']),t[:200])
    pg.click('[data-lang=hi]'); pg.wait_for_timeout(200); ok('button follows the chosen language','आगे बढ़ें' in pg.inner_text('#lgGo'))
    pg.screenshot(path='/home/claude/rj-1-lang.png')
    pg.click('#lgGo'); pg.wait_for_timeout(800)
    ok('welcome in Hindi','MYPRINTINGO के साथ डिलीवरी करें' in pg.inner_text('body') and 'राइडर के रूप में जुड़ें' in pg.inner_text('body'),pg.inner_text('body')[:300])
    pg.screenshot(path='/home/claude/rj-2-welcome-hi.png')
    pg.click('#wLang'); pg.wait_for_timeout(300); pg.click('[data-lang=gu]'); pg.click('#lgGo'); pg.wait_for_timeout(600)
    ok('back to Gujarati','રાઇડર તરીકે જોડાઓ' in pg.inner_text('body'))
    pg.click('#wJoin'); pg.wait_for_timeout(300)
    pg.click('#jNext'); pg.wait_for_timeout(200); ok('mobile checked in Gujarati','10 આંકડાનો' in pg.inner_text('body'))
    pg.fill('#j_mobile',mob); pg.click('#jNext'); pg.wait_for_timeout(1200)
    ok('code box after send',pg.query_selector('#j_code') is not None,pg.inner_text('body')[:300])
    pg.screenshot(path='/home/claude/rj-3-step1.png')
    pg.fill('#j_code',code(mob)); pg.click('#jNext'); pg.wait_for_timeout(400)
    ok('step 2',"પગલું 2 / 4" in pg.inner_text('body'))
    pg.fill('#j_name','Ramesh Kumar'); pg.click('#jNext'); pg.wait_for_timeout(200); ok('selfie needed','તમારો ફોટો લો' in pg.inner_text('body'))
    pg.set_input_files('[data-jf=selfie]',files=img('selfie')); pg.wait_for_timeout(700)
    pg.fill('#j_area','Wadhwan'); pg.screenshot(path='/home/claude/rj-4-step2.png')
    pg.click('#jNext'); pg.wait_for_timeout(400); ok('step 3',"પગલું 3 / 4" in pg.inner_text('body'))
    pg.click('[data-veh=scooter]'); pg.wait_for_timeout(300)
    pg.fill('#j_vehicleNo','GJ13AB1234'); pg.fill('#j_dlNo','GJ1320190012345')
    pg.set_input_files('[data-jf=dl]',files=img('dl')); pg.wait_for_timeout(600)
    pg.set_input_files('[data-jf=idproof]',files=img('id')); pg.wait_for_timeout(600)
    ok('values kept after adding photos',pg.input_value('#j_vehicleNo')=='GJ13AB1234' and pg.input_value('#j_dlNo')=='GJ1320190012345')
    pg.screenshot(path='/home/claude/rj-5-step3.png',full_page=True)
    pg.click('#jNext'); pg.wait_for_timeout(400); ok('step 4',"પગલું 4 / 4" in pg.inner_text('body'))
    pg.fill('#j_upi','ramesh@okaxis'); pg.click('[data-shift=evening]'); pg.click('#jNext'); pg.wait_for_timeout(200); ok('date of birth needed','જન્મ તારીખ પસંદ કરો' in pg.inner_text('body'))
    import datetime; pg.select_option('#j_dd','1'); pg.select_option('#j_dm','1'); pg.select_option('#j_dy',str(datetime.date.today().year-17)); pg.click('#jNext'); pg.wait_for_timeout(200); ok('under 18 refused','18 વર્ષ' in pg.inner_text('#j_adult_e'))
    pg.select_option('#j_dd','3'); pg.select_option('#j_dm','8'); pg.select_option('#j_dy','1996'); pg.wait_for_timeout(100); ok('age counted','ઉંમર' in pg.inner_text('#j_age')); pg.check('#j_bday'); pg.click('#jNext'); pg.wait_for_timeout(200); ok('rules must be ticked','ટિક કરો' in pg.inner_text('body')); pg.check('#j_agree'); pg.screenshot(path='/home/claude/rj-6-step4.png',full_page=True)
    pg.click('#jNext'); pg.wait_for_timeout(1800)
    ok('waiting screen','તમારી અરજી મળી ગઈ' in pg.inner_text('body'),pg.inner_text('body')[:300])
    pg.screenshot(path='/home/claude/rj-7-wait.png')
    # admin page
    a=b.new_context(viewport={'width':1366,'height':900}); ap=a.new_page(); aerr=[]; ap.on('pageerror',lambda e:aerr.append(str(e)))
    ap.goto(B+'/admin'); ap.fill('input[autocomplete=username]','admin'); ap.fill('input[type=password]','Admin1234'); ap.keyboard.press('Enter'); ap.wait_for_timeout(1500)
    ap.goto(B+'/admin#/riders/applications'); ap.wait_for_timeout(1800)
    at=ap.inner_text('#view'); ok('admin applications page shows the applicant','Ramesh Kumar' in at and 'GJ13AB1234' in at and 'Number checked by SMS' in at and 'Evening' in at,at[:400])
    ok('documents shown',len(ap.query_selector_all('#view img'))==3)
    ap.screenshot(path='/home/claude/rj-admin.png')
    ap.click('[data-apok]'); ap.wait_for_timeout(500); ap.click('[data-yes]'); ap.wait_for_timeout(1500)
    ok('approved from the page',any(r['mobile']==mob for r in api('GET','/riders')['rows']))
    ok('no admin script errors',not aerr,aerr)
    pg.click('#wtGo'); pg.wait_for_timeout(1500)
    ok('app says approved','અભિનંદન' in pg.inner_text('body'),pg.inner_text('body')[:200])
    pg.screenshot(path='/home/claude/rj-8-ok.png')
    pg.click('#okGo'); pg.wait_for_timeout(1800)
    ok('rider app opens in Gujarati','તમે ઓફલાઇન છો' in pg.inner_text('#onBtn') and 'Ramesh Kumar' in pg.inner_text('.hd'),pg.inner_text('body')[:200])
    pg.screenshot(path='/home/claude/rj-9-home-gu.png')
    pg.click('.nav [data-tab=acc]'); pg.wait_for_timeout(500); ok('profile shows details','GJ13AB1234' in pg.inner_text('#tAcc') and 'ramesh@okaxis' in pg.inner_text('#tAcc'),pg.inner_text('#tAcc')[:300])
    pg.click('[data-setlang=hi]'); pg.wait_for_timeout(500)
    ok('switch to Hindi in profile','आप ऑफलाइन हैं' in pg.inner_text('#onBtn') and 'मेरी जानकारी' in pg.inner_text('#tAcc'))
    pg.screenshot(path='/home/claude/rj-10-profile-hi.png',full_page=True)
    ok('no rider app script errors',not errs,errs)
    # new phone: log in with SMS code
    time.sleep(46)
    n=b.new_context(viewport={'width':390,'height':844}); n.add_init_script("localStorage.setItem('mp_rider_lang','en')"); np_=n.new_page(); nerr=[]; np_.on('pageerror',lambda e:nerr.append(str(e)))
    np_.goto(B+'/rider.html'); np_.wait_for_timeout(800); np_.click('#wLogin'); np_.wait_for_timeout(300)
    np_.fill('#l_mobile',mob); np_.click('#lGo'); np_.wait_for_timeout(1200); np_.fill('#l_code',code(mob)); np_.click('#lGo'); np_.wait_for_timeout(1800)
    ok('login on a new phone opens the app','Ramesh Kumar' in np_.inner_text('.hd') and 'OFFLINE' in np_.inner_text('#onBtn'),np_.inner_text('body')[:300])
    ok('no script errors on login',not nerr,nerr)
    # sample of the joining screens
    d=b.new_context(viewport={'width':390,'height':844}); d.add_init_script("localStorage.setItem('mp_rider_lang','gu')"); dp=d.new_page(); dp.goto(B+'/rider.html?demo=join'); dp.wait_for_timeout(600)
    ok('sample joining works without the server','રાઇડર તરીકે જોડાઓ' in dp.inner_text('body'))
    b.close()
print(f'rider_join_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗',x) for x in F]
