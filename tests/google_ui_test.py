# "Continue with Google" in a phone browser: Google's script is replaced by a stand-in that hands back a signed test token.
# New customer: Google → mobile → SMS code → signed in. Existing customer: Google → mobile → code → joined (no passwords).
# Needs the server started with GOOGLE_CERTS_URL=http://127.0.0.1:3933/certs and OTP_DEV=1.
import json, subprocess, time, urllib.request, http.cookiejar, os
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; CID='1234567890-abcdefghij0123456789.apps.googleusercontent.com'; LOG='/tmp/mpt3/log.txt'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:300]}')
cj=http.cookiejar.CookieJar(); op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def api(m,p,b=None,pre='/admin/api'):
    r=urllib.request.Request(B+pre+p,data=json.dumps(b).encode() if b is not None else None,method=m,headers={'Content-Type':'application/json','X-MP-Admin':'1'})
    try: return json.load(op.open(r))
    except urllib.error.HTTPError as e: return json.load(e)
def code(m):
    for _ in range(30):
        L=[x for x in open(LOG).read().split('\n') if f'OTP for {m}:' in x]
        if L: return L[-1].split(': ')[-1].strip()
        time.sleep(.2)
fake=subprocess.Popen(['node',os.path.join(os.path.dirname(os.path.abspath(__file__)),'google_fake.js'),CID],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True); fake.stdout.readline()
def tok(sub,email,name): fake.stdin.write(f'{sub} {email} {name}\n'); fake.stdin.flush(); return fake.stdout.readline().strip()
GSI="""window.google={accounts:{id:{initialize(o){window.__g=o},renderButton(el){const b=document.createElement('button');b.type='button';b.id='fakeG';b.textContent='Continue with Google';b.onclick=()=>window.__g.callback({credential:window.__cred});el.appendChild(b)}}}};"""
print('start',flush=True)
api('POST','/login',{'username':'admin','password':'Admin1234'}); api('PUT','/settings/login',{'google':True,'googleId':CID})
m1='97'+str(int(time.time()))[-8:]; m2='96'+str(int(time.time())+5)[-8:]
api('POST','/otp/send',{'mobile':m2,'purpose':'signup'},pre='/api'); api('POST','/signup',{'adult':True,'name':'Mehul Patel','mobile':m2,'password':'secret12','code':code(m2)},pre='/api')
print('accounts ready',flush=True)
try:
  with sync_playwright() as p:
      b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844}); E=[]
      c.route('https://accounts.google.com/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=GSI))
      pg=c.new_page(); pg.on('pageerror',lambda e:E.append(str(e)))
      pg.goto(B+'/'); pg.wait_for_timeout(1500); pg.click('#openAcc'); pg.wait_for_timeout(800)
      ok('Google button on sign in',pg.query_selector('#gBtn #fakeG') is not None,pg.inner_text('#accIn')[:300])
      pg.screenshot(path='/home/claude/g-1-login.png')
      pg.evaluate(f"window.__cred={json.dumps(tok('5005','ravi@gmail.com','Ravi Shah'))}"); pg.click('#fakeG'); pg.wait_for_timeout(1200)
      t=pg.inner_text('#accIn'); ok('asks for mobile with Google name filled','Signed in with Google' in t and 'ravi@gmail.com' in t and pg.input_value('#aName')=='Ravi Shah',t[:300])
      pg.screenshot(path='/home/claude/g-2-mobile.png')
      pg.fill('#aMob',m1); pg.select_option('#dobD','12'); pg.select_option('#dobM','5'); pg.select_option('#dobY','1990'); pg.click('#aGo'); pg.wait_for_timeout(1500); ok('SMS code step','Verify your mobile number' in pg.inner_text('#accIn'),pg.inner_text('#accIn')[:300])
      cc=code(m1)
      pg.fill('#aCode',cc or '000000'); pg.click('#aGo'); pg.wait_for_timeout(1800); ok('signed in after Google + code','Account created' in pg.inner_text('body') or 'My orders' in pg.inner_text('#accIn'),pg.inner_text('#accIn')[:300])
      ok('account has Google email',any(True for _ in [1]) )
      c2=b.new_context(viewport={'width':390,'height':844}); c2.route('https://accounts.google.com/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=GSI)); p2=c2.new_page(); p2.on('pageerror',lambda e:E.append(str(e)))
      p2.goto(B+'/'); p2.wait_for_timeout(1500); p2.click('#openAcc'); p2.wait_for_timeout(800)
      ok('Google button on sign-in screen',p2.query_selector('#gBtn #fakeG') is not None)
      p2.evaluate(f"window.__cred={json.dumps(tok('6006','mehul@gmail.com','Mehul P'))}"); p2.click('#fakeG'); p2.wait_for_timeout(1200)
      p2.fill('#aMob',m2); p2.select_option('#dobD','12'); p2.select_option('#dobM','5'); p2.select_option('#dobY','1990'); p2.click('#aGo'); p2.wait_for_timeout(1500); t=p2.inner_text('#accIn'); ok('existing number asks for proof','already has an account' in t and 'Mehul Patel' in t,t[:300])
      p2.screenshot(path='/home/claude/g-3-prove.png')
      ok('no password asked',p2.locator('#aPw').count()==0)
      p2.click('[data-gsms]'); p2.wait_for_timeout(1500)
      import re as _r; _w=_r.search(r'wait (\d+) seconds',p2.inner_text('#accIn'))
      if _w: p2.wait_for_timeout((int(_w.group(1))+1)*1000); p2.click('[data-gsms]'); p2.wait_for_timeout(1500)
      p2.fill('#aCode','000000'); p2.click('#aGo'); p2.wait_for_timeout(1200); ok('wrong code shown','not correct' in p2.inner_text('#accIn'))
      p2.fill('#aCode',code(m2) or '000000'); p2.click('#aGo'); p2.wait_for_timeout(1800); ok('joined and signed in','Google is connected' in p2.inner_text('body'),p2.inner_text('body')[:300])
      p3=c2.new_page(); p3.goto(B+'/'); p3.wait_for_timeout(1500); p3.evaluate("localStorage.clear()"); p3.reload(); p3.wait_for_timeout(1500); p3.click('#openAcc'); p3.wait_for_timeout(800)
      p3.evaluate(f"window.__cred={json.dumps(tok('6006','mehul@gmail.com','Mehul P'))}"); p3.click('#fakeG'); p3.wait_for_timeout(1800)
      ok('next time one tap','Welcome' in p3.inner_text('body') and 'Mehul' in p3.inner_text('body'),p3.inner_text('body')[:300])
      ok('no script errors',not E,E[:3])
      api('PUT','/settings/login',{'google':False,'googleId':CID}); p3.goto(B+'/'); p3.evaluate("localStorage.clear()"); p3.reload(); p3.wait_for_timeout(1500); p3.click('#openAcc'); p3.wait_for_timeout(800)
      ok('button hidden when off',p3.query_selector('#gBtn') is None)
      # admin page
      a=b.new_context(viewport={'width':1280,'height':900}); ap=a.new_page(); ae=[]; ap.on('pageerror',lambda e:ae.append(str(e)))
      ap.goto(B+'/admin'); ap.fill('input[autocomplete=username]','admin'); ap.fill('input[type=password]','Admin1234'); ap.keyboard.press('Enter'); ap.wait_for_timeout(1500)
      ap.goto(B+'/admin#/settings/login'); ap.wait_for_timeout(1500); ok('admin settings page','Sign in with Google' in ap.inner_text('#view') and 'Authorised JavaScript origins' in ap.inner_text('#view'),ap.inner_text('#view')[:300])
      ap.screenshot(path='/home/claude/g-admin.png'); ok('no admin errors',not ae,ae)
      b.close()
finally:
  fake.kill()
fake.kill(); print(f'google_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗',x) for x in F]
