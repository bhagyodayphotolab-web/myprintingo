"""Browser tests for validation and error handling. Usage: python3 ui_test.py http://localhost:3922"""
import sys, json, time, re, urllib.request
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3922'
F = '/home/claude/tests/files/'
SHOTS = '/home/claude/tests/shots/'
import os; os.makedirs(SHOTS, exist_ok=True)
P = 0; FAILS = []; LAST = ['']
def ok(name, cond, info=''):
    global P
    if cond: P += 1; LAST[0] = name
    else: FAILS.append(f'{name} :: {str(info)[:300]}')

def ferr(pg, sel):  # field error text next to an input
    return pg.evaluate("""s=>{const el=document.querySelector(s);if(!el)return 'NO FIELD';const box=el.closest('label')||el.parentElement;const f=box.querySelector(':scope > .fe');return (el.getAttribute('aria-invalid')==='true'?'[inv] ':'')+(f&&!f.hidden?f.textContent:'')}""", sel)
def toast(pg):
    return pg.evaluate("(()=>{const t=document.getElementById('toast');return t.style.display!=='none'?(t.className+' | '+t.textContent):''})()")

M = '7' + str(int(time.time()))[-9:]
def run(p):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(B + '/'); pg.wait_for_timeout(1500)
    ok('page loads without script errors', not errors, errors)

    # ---------- sign in: Google or mobile code only, no passwords ----------
    pg.click('#openAcc'); pg.wait_for_timeout(300)
    ok('no password boxes when codes work', pg.locator('#accIn input[type=password]').count() == 0, pg.text_content('#accIn')[:200])
    if pg.locator('[data-am="otp"]').count(): pg.click('[data-am="otp"]'); pg.wait_for_timeout(200)
    ok('step 1 asks only the mobile number', pg.locator('#accIn input').count() == 1 and pg.locator('#aMob').count() == 1)
    pg.click('#aGo'); pg.wait_for_timeout(200)
    ok('empty: mobile error', 'Please enter your mobile' in ferr(pg, '#aMob'), ferr(pg, '#aMob'))
    pg.fill('#aMob', '+91 98250 1234x'); ok('letters stay visible so the error can explain', 'only numbers' in (pg.press('#aMob', 'Tab') or ferr(pg, '#aMob')), ferr(pg, '#aMob'))
    pg.fill('#aMob', '+91 ' + M[:5] + ' ' + M[5:])
    ok('pasted +91 number becomes 10 digits', pg.input_value('#aMob') == M, pg.input_value('#aMob'))
    pg.click('#aGo'); pg.wait_for_timeout(1200)
    ok('step 2 asks only the code', pg.locator('#accIn input').count() == 1 and pg.locator('#aCode').count() == 1, (pg.text_content('#accIn') or '')[:200])
    ok('step 2 shows the number', '+91 ' + M in (pg.text_content('#accIn') or ''))
    rs = pg.text_content('[data-resend]') or ''
    ok('resend waits with countdown', 'in 4' in rs and pg.is_disabled('[data-resend]'), rs)
    pg.fill('#aCode', '12a'); ok('code box keeps only digits', pg.input_value('#aCode') == '12', pg.input_value('#aCode'))
    pg.click('#aGo'); pg.wait_for_timeout(300)
    ok('short code error', 'exactly 6 digits' in ferr(pg, '#aCode'), ferr(pg, '#aCode'))
    pg.fill('#aCode', '000000'); pg.click('#aGo'); pg.wait_for_timeout(900)
    ok('wrong code: error on code field, no name step', 'not correct' in ferr(pg, '#aCode') and pg.locator('#aName').count() == 0, ferr(pg, '#aCode'))
    import re as _re
    code = _re.findall(r'OTP for ' + M + r': (\d{6})', open('/tmp/mpt3/log.txt').read())[-1]
    pg.fill('#aCode', code); pg.click('#aGo'); pg.wait_for_timeout(1000)
    ok('new number: step 3 asks the name', pg.locator('#aName').count() == 1 and pg.locator('#aCode').count() == 0, (pg.text_content('#accIn') or '')[:200])
    pg.click('#aGo'); pg.wait_for_timeout(200)
    ok('empty name error', 'Please enter your name' in ferr(pg, '#aName'), ferr(pg, '#aName'))
    pg.fill('#aName', 'R2D2'); pg.press('#aName', 'Tab')
    ok('name with digits: live error', 'only letters' in ferr(pg, '#aName'), ferr(pg, '#aName'))
    pg.fill('#aName', 'Ravi Patel'); ok('error clears as soon as fixed', ferr(pg, '#aName') == '', ferr(pg, '#aName'))
    pg.click('#aGo'); pg.wait_for_timeout(500)
    ok('date of birth needed', 'date of birth' in (pg.text_content('#aErr') or ''), pg.text_content('#aErr'))
    import datetime; ky = str(datetime.date.today().year - 15)
    pg.select_option('#dobD','1'); pg.select_option('#dobM','1'); pg.select_option('#dobY', ky); pg.wait_for_timeout(200)
    ok('under 18: age shown, parent message, button off', 'Age 15' in pg.inner_text('#dobAge') and pg.is_visible('#dobMsg') and pg.is_disabled('#aGo') and not pg.is_visible('#aBday'), [pg.inner_text('#dobAge'), pg.is_disabled('#aGo')])
    pg.check('#aBday') if pg.is_visible('#aBday') else None
    pg.select_option('#dobD','12'); pg.select_option('#dobM','5'); pg.select_option('#dobY','1990'); pg.wait_for_timeout(200)
    ok('adult: age counted, button on, wishes box shown', 'counted by itself' in pg.inner_text('#dobAge') and not pg.is_disabled('#aGo') and pg.is_visible('#aBday'), pg.inner_text('#dobAge'))
    pg.check('#aBday'); pg.click('#aGo'); pg.wait_for_timeout(1200)
    ok('account made and signed in', 'Welcome' in (pg.text_content('#accIn') or '') + toast(pg) and 'ok' in toast(pg), toast(pg))
    pg.click('[data-ax]'); pg.wait_for_timeout(200)

    # same number in a second browser: straight in, no name step
    pg2 = ctx.browser.new_context().new_page(); pg2.goto(B + '/'); pg2.wait_for_timeout(1000)
    pg2.wait_for_timeout(46000)  # one code every 45 seconds per number
    pg2.click('#openAcc'); pg2.wait_for_timeout(300)
    if pg2.locator('[data-am="otp"]').count(): pg2.click('[data-am="otp"]')
    pg2.fill('#aMob', M); pg2.click('#aGo'); pg2.wait_for_timeout(1200)
    code = _re.findall(r'OTP for ' + M + r': (\d{6})', open('/tmp/mpt3/log.txt').read())[-1]
    pg2.fill('#aCode', code); pg2.click('#aGo'); pg2.wait_for_timeout(1200)
    ok('existing customer signs in with the code only', pg2.locator('#aName').count() == 0 and 'Welcome' in toast(pg2), toast(pg2))
    pg2.context.close()

    # ---------- address ----------
    pg.click('#openAcc'); pg.click('[data-am2="addr"]'); pg.wait_for_timeout(800)
    pg.click('[data-how="type"]'); pg.click('#adSave'); pg.wait_for_timeout(300)
    ok('address empty: house error', 'Please enter the house' in ferr(pg, '#fHouse'), ferr(pg, '#fHouse'))
    ok('address empty: area error', 'Please enter the society' in ferr(pg, '#fArea'), ferr(pg, '#fArea'))
    ok('address empty: pin error', '6 digit pincode' in ferr(pg, '#fPin'), ferr(pg, '#fPin'))
    pg.fill('#fHouse', 'B-12 <Shiv>'); pg.fill('#fArea', 'Wadhwan Road'); pg.fill('#fPin', '012345'); pg.fill('#fRp', '12345'); pg.fill('#fRn', 'R2'); pg.click('#adSave'); pg.wait_for_timeout(300)
    ok('address: bad characters', 'cannot have these characters' in ferr(pg, '#fHouse'), ferr(pg, '#fHouse'))
    ok('address: pin outside India (courier covers all India)', 'pincode' in ferr(pg, '#fPin'), ferr(pg, '#fPin'))
    ok('address: receiver mobile', '10 digits' in ferr(pg, '#fRp'), ferr(pg, '#fRp'))
    ok('address: receiver name', ferr(pg, '#fRn') != '', ferr(pg, '#fRn'))
    pg.fill('#fHouse', 'B-12 Shiv Apartment'); pg.fill('#fPin', '363001'); pg.fill('#fRp', ''); pg.fill('#fRn', 'Ravi Patel')
    # server error shown on field: force a 500 once
    pg.route('**/api/addresses', lambda r: r.fulfill(status=500, body='<html>crash</html>') if r.request.method == 'POST' else r.continue_())
    pg.click('#adSave'); pg.wait_for_timeout(800)
    ok('server 500: friendly message, no code', 'could not finish this' in pg.text_content('#adErr') and '500' not in pg.text_content('#adErr'), pg.text_content('#adErr'))
    ok('typed address kept after error', pg.input_value('#fHouse') == 'B-12 Shiv Apartment')
    pg.unroute('**/api/addresses')
    pg.click('#adSave'); pg.wait_for_timeout(1000)
    ok('address saved', 'Address saved' in toast(pg), toast(pg))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)

    # ---------- product: files and text ----------
    pg.goto(B + '/#product-pp'); pg.wait_for_timeout(800)
    pg.set_input_files('#pFile', [F + 'notes.txt', F + 'empty.jpg', F + 'good.jpg', F + 'tiny.png', F + 'broken.jpg']); pg.wait_for_timeout(1500)
    txt = pg.text_content('.upw') or ''
    ok('txt file refused with reason', 'notes.txt” is not a photo' in txt, txt[:400])
    ok('empty file refused', 'empty.jpg” is empty' in txt, txt[:400])
    ok('tiny image refused', 'too small to print' in txt, txt[:400])
    ok('damaged image refused', 'could not be opened' in txt, txt[:400])
    ok('good photo kept', pg.locator('.flist li').count() == 1 and 'good.jpg' in pg.text_content('.flist'), pg.locator('.flist li').count())
    pg.click('#pTxtB'); pg.fill('#pTxt', 'Name <b>Ravi</b>')
    ok('note counter shows', '/ 300' in (pg.text_content('#pTxtW') or ''))
    pg.click('#pAdd'); pg.wait_for_timeout(300)
    ok('note with < > blocked at add to cart', 'cannot have these characters' in ferr(pg, '#pTxt'), ferr(pg, '#pTxt'))
    ok('note maxlength 300', pg.get_attribute('#pTxt', 'maxlength') == '300')
    pg.fill('#pTxt', 'Ravi Patel, white background'); pg.click('#pAdd'); pg.wait_for_timeout(600)
    ok('added to cart after fixing', '#cart' in pg.url, pg.url)

    # shraddhanjali dates
    pg.goto(B + '/#product-shr'); pg.wait_for_timeout(800)
    pg.fill('[data-cff="born"]', '1950-05-10'); pg.fill('[data-cff="died"]', '1940-01-01')
    ok('date of passing before birth refused', 'cannot be before' in ferr(pg, '[data-cff="died"]'), ferr(pg, '[data-cff="died"]'))
    pg.fill('[data-cff="died"]', '2099-01-01')
    ok('future date of passing refused', 'future' in ferr(pg, '[data-cff="died"]'), ferr(pg, '[data-cff="died"]'))
    pg.click('#pAdd'); pg.wait_for_timeout(300)
    ok('cannot add shraddhanjali with wrong date', '#product-shr' in pg.url)
    pg.fill('[data-cff="died"]', '2026-11-30'); pg.fill('[data-cff="name"]', 'Late Shri Ramesh Patel'); pg.click('#pAdd'); pg.wait_for_timeout(600)
    ok('shraddhanjali added after fix', '#cart' in pg.url, pg.url)

    # ---------- checkout failures ----------
    pg.goto(B + '/#checkout'); pg.wait_for_timeout(1500)
    pg.check('input[name="pay"][value="cod"]'); pg.wait_for_timeout(400)
    pg.route('**/api/orders', lambda r: r.abort() if r.request.method == 'POST' else r.continue_())
    pg.click('#placeOrder'); pg.wait_for_timeout(1500)
    ce = pg.text_content('#coErr') or ''
    ok('network drop during upload: clear message', 'internet' in ce and 'Try again' in ce, ce)
    ok('cart kept after failed order', pg.evaluate("JSON.parse(localStorage.getItem('mp_cart')).length") == 2)
    pg.wait_for_selector('#placeOrder', timeout=10000); ok('place order button usable again', pg.is_enabled('#placeOrder'))
    pg.unroute('**/api/orders')
    # double tap: only one order
    pg.click('#placeOrder'); pg.click('#placeOrder', force=True, no_wait_after=True) if pg.is_enabled('#placeOrder') else None
    pg.wait_for_timeout(2500)
    ok('order placed after retry', 'Thank you' in (pg.text_content('#v-checkout') or ''), (pg.text_content('#v-checkout') or '')[:200])
    tok = pg.evaluate("JSON.parse(localStorage.getItem('mp_tok'))")
    req = urllib.request.Request(B + '/api/orders', headers={'Authorization': 'Bearer ' + tok}); n = len(json.load(urllib.request.urlopen(req))['orders'])
    ok('only one order saved', n == 1, n)

    # online payment failure (Razorpay keys are fake in this test server)
    pg.goto(B + '/#product-visa'); pg.wait_for_timeout(600); pg.click('#pAdd'); pg.wait_for_timeout(500)
    pg.goto(B + '/#checkout'); pg.wait_for_timeout(1500); pg.check('input[name="pay"][value="online"]'); pg.wait_for_timeout(400)
    pg.click('#placeOrder'); pg.wait_for_timeout(2500)
    vt = pg.text_content('#v-checkout') or ''
    ok('payment could not start: order saved + reason shown', 'Order saved' in vt and 'could not open' in vt, vt[:300])
    pg.screenshot(path=SHOTS + 'pay_fail.png')

    # bad reply from server
    pg.route('**/api/orders', lambda r: r.fulfill(status=200, body='oops not json') if r.request.method == 'GET' else r.continue_())
    pg.click('#openAcc'); pg.click('[data-am2="orders"]'); pg.wait_for_timeout(1000)
    ot = pg.text_content('#ords') or ''
    ok('unreadable server reply: message + Try again', 'could not read' in ot and 'Try again' in ot, ot)
    pg.unroute('**/api/orders'); pg.click('[data-retry]'); pg.wait_for_timeout(1000)
    ok('Try again loads the orders', pg.locator('#ords .ord').count() >= 2, pg.locator('#ords .ord').count())
    pg.keyboard.press('Escape')

    # session expired
    urllib.request.urlopen(urllib.request.Request(B + '/api/logout', method='POST', headers={'Authorization': 'Bearer ' + tok}))
    pg.click('#openAcc'); pg.click('[data-am2="addr"]'); pg.wait_for_timeout(1200)
    at = pg.text_content('#accIn') or ''
    ok('expired session: asked to sign in again, cart saved', 'sign-in has expired' in at and 'cart is saved' in at, at[:200] + ' | ' + toast(pg))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)

    # offline
    ctx.set_offline(True); pg.wait_for_timeout(300)
    ok('offline bar shown', pg.is_visible('#netbar'))
    pg.goto(B + '/#home') if False else None
    ctx.set_offline(False); pg.wait_for_timeout(300)
    ok('offline bar hides when back online', not pg.is_visible('#netbar') and 'back online' in toast(pg), toast(pg))

    # ---------- bulk quote ----------
    pg.goto(B + '/#bulk'); pg.wait_for_timeout(600)
    pg.fill('#bQty', ''); pg.click('#bulkGo'); pg.wait_for_timeout(300)
    ok('quote empty: name error', 'Please enter your name' in ferr(pg, '#bName'), ferr(pg, '#bName'))
    ok('quote empty: qty error', 'quantity' in ferr(pg, '#bQty'), ferr(pg, '#bQty'))
    pg.fill('#bName', 'Shop Owner'); pg.fill('#bPhone', '98250'); pg.fill('#bQty', '50'); pg.fill('#bEmail', 'shop@'); pg.click('#bulkGo'); pg.wait_for_timeout(300)
    ok('quote short mobile', '10 digits' in ferr(pg, '#bPhone'), ferr(pg, '#bPhone'))
    ok('quote qty below 100', 'start at 100' in ferr(pg, '#bQty'), ferr(pg, '#bQty'))
    ok('quote bad email', 'valid email' in ferr(pg, '#bEmail'), ferr(pg, '#bEmail'))
    pg.fill('#bQty', 'abc'); ok('quote qty keeps digits only', pg.input_value('#bQty') == '', pg.input_value('#bQty'))
    pg.fill('#bPhone', '9825012345'); pg.fill('#bQty', '1000'); pg.fill('#bEmail', 'shop@gmail.com'); pg.fill('#bNote', '3x6 ft flex, 10 pieces')
    pg.click('#bulkGo'); pg.wait_for_timeout(1000)
    ok('quote sent: thank you message', 'Thank you, Shop Owner' in (pg.text_content('#bulkOk') or ''), pg.text_content('#bulkOk'))
    pg.fill('#bName', 'Shop Owner'); pg.fill('#bPhone', '9825012345'); pg.fill('#bQty', '1000'); pg.click('#bulkGo'); pg.wait_for_timeout(1000)
    ok('quote duplicate: told politely', 'already have this request' in (pg.text_content('#bulkErr') or ''), pg.text_content('#bulkErr'))

    # missing product
    pg.goto(B + '/#product-nothing'); pg.wait_for_timeout(400)
    ok('unknown product link: warning and home page', 'not available' in toast(pg), toast(pg))

    # crash safety net
    pg.evaluate("setTimeout(()=>{throw new Error('test crash')},0)"); pg.wait_for_timeout(300)
    ok('unexpected crash: friendly refresh message', 'stopped working' in toast(pg) and 'Refresh' in toast(pg), toast(pg))

    # mobile layout of errors
    m = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    m.goto(B + '/'); m.wait_for_timeout(1000); m.click('#openAcc'); m.wait_for_timeout(300); (m.locator('[data-am="otp"]').count() and m.click('[data-am="otp"]')); m.fill('#aMob', '12'); m.click('#aGo'); m.wait_for_timeout(300)
    m.screenshot(path=SHOTS + 'mobile_signup_errors.png')
    w = m.evaluate("Math.max(...[...document.querySelectorAll('.fe')].map(e=>e.getBoundingClientRect().right))")
    ok('mobile: error text fits the screen', w <= 390, w)
    m.keyboard.press('Escape'); m.goto(B + '/#bulk'); m.wait_for_timeout(500); m.click('#bulkGo'); m.wait_for_timeout(300); m.locator('#bulkForm').screenshot(path=SHOTS + 'mobile_quote_errors.png')
    ok('no script errors during all tests', not [e for e in errors if 'test crash' not in e], errors)
    b.close()

with sync_playwright() as p:
    try: run(p)
    except Exception as e: FAILS.append('CRASHED: ' + str(e)[:700])
print('LAST PASSED:', LAST[0]); print(f'\nPASS {P}  FAIL {len(FAILS)}')
for f in FAILS: print(' ✗', f)
