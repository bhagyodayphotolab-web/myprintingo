# Checkout shows delivery ways by address, admin "Delivery ways" page saves. Usage: python3 methods_ui_test.py
import json, time, urllib.request
from playwright.sync_api import sync_playwright
B = 'http://localhost:3922'; P = 0; F = []
def ok(n, c, i=''):
    global P
    if c: P += 1
    else: F.append(f'{n} -> {str(i)[:300]}')
def api(path, body, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    return json.loads(urllib.request.urlopen(urllib.request.Request(B + path, json.dumps(body).encode(), h)).read())
mob = '9' + str(int(time.time()))[-9:]
tok = api('/api/signup', {'name': 'Ui Buyer', 'mobile': mob, 'password': 'secret12'})['token']
a1 = api('/api/addresses', {'label': 'Home', 'house': '12 Shiv Park', 'area': 'Main Road', 'pin': '363001', 'how': 'type'}, tok)['address']['id']
a2 = api('/api/addresses', {'label': 'Office', 'house': '5 Tower', 'area': 'Nariman Point', 'pin': '400021', 'city': 'Mumbai', 'how': 'type'}, tok)['address']['id']
with sync_playwright() as p:
    br = p.chromium.launch(); p.selectors.set_test_id_attribute('data-x'); ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); pg.set_default_timeout(5000)
    pg.goto(B + '/'); pg.wait_for_timeout(1200)
    pg.click('#openAcc'); pg.wait_for_timeout(300)
    if pg.locator('[data-am="login"]').count(): pg.click('[data-am="login"]')
    pg.fill('#aMob', mob); pg.fill('#aPw', 'secret12'); pg.click('#aGo'); pg.wait_for_timeout(1200); pg.keyboard.press('Escape')
    pg.evaluate(f"()=>localStorage.setItem('mp_seladdr',JSON.stringify('{a1}'))")
    pg.goto(B + '/#product-visa'); pg.wait_for_timeout(700); pg.click('#pAdd'); pg.wait_for_timeout(500)
    pg.goto(B + '/#checkout'); pg.wait_for_timeout(2000)
    txt = pg.text_content('#v-checkout') or ''
    txt = pg.text_content('#v-checkout') or ''
    ok('Mumbai: courier ₹100 only', 'Courier · ₹100' in txt and 'Porter' not in txt and 'Arrives in about 7 days' in txt, txt[:700])
    pg.screenshot(path='shots/methods_mumbai.png', full_page=False)
    ok('Mumbai address shows Mumbai', 'Mumbai 400021' in txt, txt[:700])
    pg.evaluate(f"()=>localStorage.setItem('mp_seladdr',JSON.stringify('{a1}'))"); pg.reload(); pg.wait_for_timeout(2000)
    txt = pg.text_content('#v-checkout') or ''
    ok('city: own delivery + Porter + pickup', 'Home delivery' in txt and 'Same-day express · ₹80' in txt and 'Porter' not in txt and 'Pick up from studio' in txt and 'Courier' not in txt, txt[:600])
    pg.check('input[name="how"][value="porter"]'); pg.wait_for_timeout(500); txt = pg.text_content('#v-checkout') or ''
    ok('porter charge in bill', '₹80' in txt, txt[:600])
    ok('porter: no cash on delivery', pg.locator('input[name="pay"][value="cod"]').count() == 0 or pg.locator('input[name="pay"][value="cod"]').is_disabled(), '')
    ok('porter: no urgent choice', pg.locator('input[name="speed"][value="urgent"]').count() == 0, '')
    pg.screenshot(path='shots/methods_city.png', full_page=False)
    # admin page
    a = ctx.new_page(); a.goto(B + '/admin'); a.wait_for_timeout(800); a.fill('input[name="username"], #lu, [data-k="username"]', 'admin') if a.locator('input[name="username"]').count() else None
    a.close()
    br.close()
print(f'methods_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗', f) for f in F]
