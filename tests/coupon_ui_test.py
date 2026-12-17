import json, urllib.request

def finish_signup(pg, mob):
    import re as _re
    pg.wait_for_timeout(600)
    if pg.locator('#aCode').count():
        t = pg.text_content('#accIn') or ''
        m = _re.search(r'code is (\d{6})', t)
        code = m.group(1) if m else _re.findall(r'OTP for ' + mob + r': (\d{6})', open('/tmp/mpt3/log.txt').read())[-1]
        pg.fill('#aCode', code); pg.click('#aGo'); pg.wait_for_timeout(900)
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} :: {str(i)[:200]}')
with sync_playwright() as p:
    b=p.chromium.launch(); a=b.new_page(); errs=[]
    a.goto(B+'/admin'); a.wait_for_timeout(500); a.fill('[data-k="username"]','admin'); a.fill('[data-k="password"]','Admin1234'); a.click('#lgo'); a.wait_for_timeout(1200)
    a.goto(B+'/admin#/coupons/new'); a.wait_for_timeout(700); a.fill('[data-k="code"]','SAVE50'); a.select_option('[data-k="type"]','flat'); a.fill('[data-k="value"]','50'); a.fill('[data-k="min"]','300'); a.click('#kgo'); a.wait_for_timeout(1000)
    s=b.new_page(); s.on('pageerror',lambda e:errs.append(str(e)))
    s.goto(B+'/'); s.wait_for_timeout(1200); s.evaluate("localStorage.clear()"); s.reload(); s.wait_for_timeout(1200)
    s.click('#openAcc'); s.click('[data-am="signup"]'); s.fill('#aName','Coupon Tester'); s.fill('#aMob','9123456780'); s.fill('#aPw','secret12'); s.fill('#aPw2','secret12'); s.click('#aGo'); finish_signup(s,'9123456780'); s.wait_for_timeout(1000); s.keyboard.press('Escape')
    s.goto(B+'/#product-pp'); s.wait_for_timeout(700); s.click('#pAdd'); s.wait_for_timeout(700)
    s.fill('#cpIn','NOPE1'); s.click('#cpGo'); s.wait_for_timeout(900); ok('wrong code explained', 'not a valid coupon' in (s.text_content('#cpErr') or ''), s.text_content('#cpErr'))
    s.fill('#cpIn','save50'); s.click('#cpGo'); s.wait_for_timeout(900); ok('min order explained', '₹300 or more' in (s.text_content('#cpErr') or ''), s.text_content('#cpErr'))
    s.goto(B+'/#product-mug'); s.wait_for_timeout(700); s.click('#pAdd'); s.wait_for_timeout(700)
    s.fill('#cpIn','save50'); s.press('#cpIn','Enter'); s.wait_for_timeout(1000); ok('coupon applied in cart', 'SAVE50 applied' in (s.text_content('#v-cart') or ''), s.text_content('.totals'))
    s.goto(B+'/#checkout'); s.wait_for_timeout(1500); s.keyboard.press('Escape'); s.wait_for_timeout(300); s.check('input[name="how"][value="pickup"]'); s.wait_for_timeout(500); s.check('input[name="pay"][value="cod"]'); s.wait_for_timeout(500)
    ok('checkout shows coupon line', 'Coupon SAVE50' in (s.text_content('#v-checkout') or ''))
    s.click('#placeOrder'); s.wait_for_timeout(2000); ok('order placed with coupon', 'Thank you' in (s.text_content('#v-checkout') or ''), s.text_content('#v-checkout')[:200])
    a.goto(B+'/admin#/coupons/SAVE50'); a.wait_for_timeout(900); ok('admin sees the coupon use', 'Used 1 time' in (a.text_content('.ph') or ''), a.text_content('.ph'))
    ok('no script errors', not errs, errs)
    b.close()
print('PASS',P,'FAIL',len(F)); [print(' ✗',x) for x in F]
