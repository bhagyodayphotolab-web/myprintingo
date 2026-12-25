# Birthday wishes and "For my child" in the browser: sign up with a date of birth, Privacy and my data,
# a passport photo order for a child with the parent's consent, and the admin Birthday wishes page.
# Usage: ./fresh.sh && python3 birthday_ui_test.py
import json, urllib.request, http.cookiejar, datetime, re
from playwright.sync_api import sync_playwright
from uilogin import code_login
B = 'http://localhost:3922'; P = 0; F = []
def ok(n, c, i=''):
    global P
    if c: P += 1
    else: F.append(f'{n} -> {str(i)[:250]}')
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def api(m, p, b=None):
    r = urllib.request.Request(B + '/admin/api' + p, data=json.dumps(b).encode() if b is not None else None, method=m, headers={'Content-Type': 'application/json', 'X-MP-Admin': '1'})
    try: return json.load(op.open(r))
    except urllib.error.HTTPError as e: return json.load(e)
api('POST', '/login', {'username': 'admin', 'password': 'Admin1234'})
mob = '9' + str(int(datetime.datetime.now().timestamp() * 1000))[-9:]
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 420, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/'); pg.wait_for_timeout(1500)
    code_login(pg, mob, 'Ravi Patel')
    ok('signed in', pg.evaluate("!!localStorage.getItem('mp_tok')"))
    # Privacy and my data: the date given at sign up, wishes off
    pg.click('#openAcc'); pg.wait_for_timeout(400); pg.click('text=Privacy and my data'); pg.wait_for_timeout(1200)
    ok('birthday box', pg.locator('#pbSave').count() == 1, pg.inner_text('#accIn')[:300])
    ok('date from sign up shown', pg.input_value('#pbD') == '12' and pg.input_value('#pbM') == '5' and pg.input_value('#pbY') == '1990', [pg.input_value('#pbD'), pg.input_value('#pbY')])
    ok('wishes off (not ticked at sign up)', not pg.is_checked('#pbOn'))
    pg.check('#pbOn'); pg.click('#pbSave'); pg.wait_for_timeout(900)
    tok = pg.evaluate("JSON.parse(localStorage.getItem('mp_tok'))")
    me = json.load(urllib.request.urlopen(urllib.request.Request(B + '/api/me/birthday', headers={'Authorization': 'Bearer ' + tok})))
    ok('switched on and saved', me.get('on') is True and me.get('dob') == '1990-05-12', me)
    pg.select_option('#pbD', ''); pg.click('#pbSave'); pg.wait_for_timeout(300)
    ok('half date refused', 'day, month and year' in pg.inner_text('#pbErr'), pg.inner_text('#pbErr'))
    pg.keyboard.press('Escape')
    # passport photo for a child
    pg.goto(B + '/#product-pp'); pg.wait_for_timeout(1200)
    ok('who is it for', pg.locator('[data-kid="1"]').count() == 1)
    pg.click('[data-kid="1"]'); pg.wait_for_timeout(400)
    ok('child form: no mobile, no date of birth', pg.locator('#kName').count() == 1 and pg.locator('#kCls').count() == 1 and 'do not ask for the child' in pg.inner_text('#kidBox'))
    pg.set_input_files('#pFile', '/tmp/exin/white.jpg'); pg.wait_for_timeout(1500)
    ok('form kept after adding the photo', pg.locator('#kName').count() == 1)
    pg.click('#pAdd'); pg.wait_for_timeout(400)
    ok('child name needed', "child's name" in pg.inner_text('#kErr'), pg.inner_text('#kErr') if pg.locator('#kErr').count() else '')
    pg.fill('#kName', 'Aarav Patel'); pg.fill('#kCls', '5'); pg.click('#pAdd'); pg.wait_for_timeout(400)
    ok('parent consent needed', 'parent or guardian' in pg.inner_text('#kErr'), pg.inner_text('#kErr'))
    pg.check('#kOk'); pg.screenshot(path='/home/claude/myprintingo/tests/shots/kid_form.png', full_page=True)
    pg.click('#pAdd'); pg.wait_for_timeout(800)
    ok('added to cart', '#cart' in pg.url, pg.url)
    cart = pg.evaluate("JSON.parse(localStorage.getItem('mp_cart'))")
    ok('cart line has the child and consent', cart and cart[-1].get('kid', {}).get('name') == 'Aarav Patel' and 'parent consent given' in cart[-1].get('txt', ''), cart)
    # place the order (pick up, pay at the studio)
    pg.goto(B + '/#checkout'); pg.wait_for_timeout(1500); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if pg.locator('input[name="how"][value="pickup"]').count(): pg.check('input[name="how"][value="pickup"]'); pg.wait_for_timeout(500)
    if pg.locator('input[name="pay"][value="cod"]').count(): pg.check('input[name="pay"][value="cod"]'); pg.wait_for_timeout(300)
    pg.click('#placeOrder'); pg.wait_for_timeout(3000)
    ok('order placed', 'Thank you' in (pg.text_content('#v-checkout') or ''), (pg.text_content('#v-checkout') or '')[:300])
    rows = api('GET', '/orders?per=20').get('rows', [])
    o = next((r for r in rows if r.get('mobile') == mob), None)
    od = api('GET', '/orders/' + o['id']) if o else {}
    s = json.dumps(od)
    ok('admin sees the child and consent on the order', 'Aarav Patel' in s and 'parent consent given' in s, s[:400])
    # admin page
    api('PUT', '/settings/notify', {'sms': '', 'waPhoneId': '579519398574288', 'waTemplate': '9', 'otpVia': 'sms'})
    pg.goto(B + '/admin/'); pg.wait_for_timeout(800)
    pg.fill('input[name=username], #u, input[autocomplete=username]', 'admin'); pg.fill('input[type=password]', 'Admin1234'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
    pg.set_viewport_size({'width': 1280, 'height': 900})
    ok('menu link', pg.locator('a[href="#/birthday"]').count() >= 1)
    pg.goto(B + '/admin#/birthday'); pg.wait_for_timeout(1500)
    t = pg.inner_text('main') if pg.locator('main').count() else pg.inner_text('body')
    ok('page shows counts and the law note', 'customers agreed' in t and 'DPDP' in t, t[:300])
    pg.check('[data-k=on]'); pg.click('#bdSave'); pg.wait_for_timeout(900)
    ok('on without template refused on the field', 'template ID' in (pg.text_content('[data-fe=template]') or ''), pg.text_content('[data-fe=template]'))
    pg.fill('[data-k=template]', '55'); pg.fill('[data-k=pct]', '20'); pg.click('#bdSave'); pg.wait_for_timeout(1200)
    st = api('GET', '/birthday')
    ok('saved from the page', st['settings']['on'] is True and st['settings']['pct'] == 20 and st['settings']['template'] == '55', st['settings'])
    pg.screenshot(path='/home/claude/myprintingo/tests/shots/admin_birthday.png', full_page=True)
    ok('no page errors', not errs, errs)
    br.close()
print(f'birthday_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗', f) for f in F]
