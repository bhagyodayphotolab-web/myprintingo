from playwright.sync_api import sync_playwright
import re,time,json,os
B='http://localhost:3922';R=[]
def ok(n,c,i=''):R.append((n,c,i))
with sync_playwright() as p:
    b=p.chromium.launch();E=[]
    a=b.new_page();a.goto(B+'/admin');a.wait_for_timeout(600)
    r=a.evaluate("""async()=>{await fetch('/admin/api/login',{method:'POST',headers:{'Content-Type':'application/json','X-MP-Admin':'1'},body:JSON.stringify({username:'admin',password:'Admin1234'})});
     const g=await (await fetch('/admin/api/settings',{headers:{'X-MP-Admin':'1'}})).json();const site=(g.settings||g).site;
     const r=await fetch('/admin/api/settings/site',{method:'PUT',headers:{'Content-Type':'application/json','X-MP-Admin':'1'},body:JSON.stringify(Object.assign({},site,{owner:'Test Owner Name',grievanceName:'Test Officer',grievanceEmail:'care@example.com',grievancePhone:'9876500000',gstin:''}))});return [r.status,await r.text()]}""")
    ok('settings saved',r[0]==200,r)
    w=b.new_page(viewport={'width':1280,'height':900});w.on('pageerror',lambda e:E.append(str(e)))
    w.goto(B+'/');w.wait_for_timeout(1800)
    ft=w.inner_text('#ftLegal');ok('footer seller + grievance',all(x in ft for x in ['ADRITI','Test Owner Name','Test Officer','9876500000','care@example.com','48 hours','1915','India']),ft)
    w.locator('#ftLegal').scroll_into_view_if_needed();w.screenshot(path='/tmp/rd/legal-foot.png')
    w.click('#openAcc');w.wait_for_timeout(500)
    ok('login notice',w.locator('#accIn .pnot').count()==1)
    w.click('#accIn .pnot summary');w.wait_for_timeout(200)
    t=w.inner_text('#accIn .pnb');ok('notice itemised',all(x in t for x in ['Mobile number','Delivery address','Photos','Test Officer']),t[:300])
    w.click('#accIn [data-pnk=gu]');w.wait_for_timeout(200);ok('notice in Gujarati','મોબાઇલ' in w.inner_text('#accIn .pnb'))
    w.click('#accIn [data-pnk=hi]');w.wait_for_timeout(200);ok('notice in Hindi','मोबाइल' in w.inner_text('#accIn .pnb'))
    w.screenshot(path='/tmp/rd/legal-login.png')
    # sign in with code
    if w.locator('[data-am="otp"]').count(): w.click('[data-am="otp"]')
    m='97'+str(int(time.time()))[-8:]
    w.fill('#aMob',m);w.click('#aGo');w.wait_for_timeout(1200)
    mm=re.search(r'code is (\d{6})',w.inner_text('#accIn'));c=mm.group(1) if mm else re.findall(r'OTP for '+m+r': (\d{6})',open('/tmp/mpt3/log.txt').read())[-1]
    w.fill('#aCode',c);w.click('#aGo');w.wait_for_timeout(1000)
    if w.locator('#aName').count(): w.fill('#aName','Priya Test');w.select_option('#dobD','12');w.select_option('#dobM','5');w.select_option('#dobY','1990');w.click('#aGo');w.wait_for_timeout(1200)
    print('AFTER',w.inner_text('#accIn')[:200]);w.evaluate("document.getElementById('acc').classList.remove('open')");w.wait_for_timeout(300)
    w.goto(B+'/#product-mug');w.wait_for_timeout(1200);ok('seller line on product','Sold and printed by ADRITI' in w.inner_text('#v-product'))
    w.evaluate("document.getElementById('openAcc').click()");w.wait_for_timeout(300);w.click('[data-am2=priv]');w.wait_for_timeout(600)
    ok('privacy screen',w.locator('#prvDl').count()==1 and w.locator('#prvDel').count()==1)
    with w.expect_download() as dl: w.click('#prvDl')
    d=dl.value;pth=d.path();j=json.load(open(pth));ok('data file',j['account']['mobile']==m and 'orders' in j,j.get('account'))
    w.click('#prvDel');w.wait_for_timeout(300);ok('needs DELETE',"type DELETE" in w.inner_text('#aErr'))
    w.fill('#delConfirm','delete');w.click('#prvDel');w.wait_for_timeout(1500)
    ok('signed out after delete','Sign in' in w.inner_text('#openAcc'),w.inner_text('#openAcc'))
    r2=w.evaluate("fetch('/api/me',{headers:{Authorization:'Bearer x'}}).then(r=>r.status)")
    ok('no errors',not E,E[:3])
    b.close()
for n,c,i in R:print('PASS' if c else 'FAIL',n,'' if c else str(i)[:300])
