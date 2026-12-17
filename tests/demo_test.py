import time

def finish_signup(pg, mob):
    import re as _re
    pg.wait_for_timeout(600)
    if pg.locator('#aCode').count():
        t = pg.text_content('#accIn') or ''
        m = _re.search(r'code is (\d{6})', t)
        code = m.group(1) if m else _re.findall(r'OTP for ' + mob + r': (\d{6})', open('/tmp/mpt3/log.txt').read())[-1]
        pg.fill('#aCode', code); pg.click('#aGo'); pg.wait_for_timeout(900)
from playwright.sync_api import sync_playwright
U='file:///home/claude/myprinting/index.html';F='/home/claude/tests/files/'
P=0;FA=[]
def ok(n,c,i=''):
    global P
    if c:P+=1
    else:FA.append(f'{n} :: {str(i)[:250]}')
ferr=lambda pg,s:pg.evaluate("s=>{const el=document.querySelector(s);const f=(el.closest('label')||el.parentElement).querySelector(':scope > .fe');return f&&!f.hidden?f.textContent:''}",s)
toast=lambda pg:pg.evaluate("(()=>{const t=document.getElementById('toast');return t.style.display!=='none'?t.className+' | '+t.textContent:''})()")
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':1280,'height':900});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U);pg.wait_for_timeout(1500)
    pg.click('#openAcc');pg.click('[data-am="signup"]');pg.fill('#aName','Ravi Patel');pg.fill('#aMob','9876543210');pg.fill('#aPw','9876543210');pg.fill('#aPw2','9876543210');pg.click('#aGo');pg.wait_for_timeout(300)
    ok('demo: password same as mobile refused',ferr(pg,'#aPw')!='',ferr(pg,'#aPw'))
    pg.fill('#aPw','secret12');pg.fill('#aPw2','secret12');pg.click('#aGo');finish_signup(pg,'9876543210');pg.wait_for_timeout(800)
    ok('demo: signup works',pg.text_content('#openAcc').startswith('Hi'),pg.text_content('#openAcc'))
    pg.keyboard.press('Escape')
    pg.goto(U+'#product-prt');pg.wait_for_timeout(600)
    pg.set_input_files('#pFile',[F+'notes.txt',F+'good.jpg']);pg.wait_for_timeout(1000)
    ok('demo: file check works',' is not a photo' in pg.text_content('.upw') and pg.locator('.flist li').count()==1)
    pg.click('#pAdd');pg.wait_for_timeout(500);pg.goto(U+'#checkout');pg.wait_for_timeout(1200)
    if pg.is_visible('#addr.open, #addr[class*=open]') or pg.evaluate("document.getElementById('addr').classList.contains('open')"):
        pg.click('[data-how="type"]');pg.fill('#fHouse','B-12 Shiv Apartment');pg.fill('#fArea','Wadhwan Road');pg.fill('#fPin','363001');pg.click('#adSave');pg.wait_for_timeout(600)
    ok('demo: address saved',pg.evaluate("!document.getElementById('addr').classList.contains('open')"))
    pg.check('input[name="pay"][value="online"]');pg.wait_for_timeout(300);pg.click('#placeOrder');pg.wait_for_timeout(800)
    pg.click('#pay [data-pq="f"]');pg.wait_for_timeout(800)
    t=pg.text_content('#v-checkout')
    ok('demo: failed payment explained, order saved','Payment failed' in t and 'Order saved' in t,t[:250])
    pg.click('#doneTrack');pg.wait_for_timeout(500);pg.click('#pay [data-pq="1"]');pg.wait_for_timeout(800)
    ok('demo: pay again succeeds','Payment received' in toast(pg),toast(pg))
    pg.keyboard.press('Escape');pg.goto(U+'#bulk');pg.wait_for_timeout(500)
    pg.fill('#bName','Shop Owner');pg.fill('#bPhone','9825012345');pg.click('#bulkGo');pg.wait_for_timeout(600)
    ok('demo: quote thank-you',('Thank you, Shop Owner' in pg.text_content('#bulkOk')) and 'Demo preview' in pg.text_content('#bulkOk'),pg.text_content('#bulkOk'))
    ok('demo: no script errors',not errs,errs)
    b.close()
print('PASS',P,'FAIL',len(FA));[print(' ✗',x) for x in FA]
