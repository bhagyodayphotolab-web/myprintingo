# Admin: Delivery ways page saves each card; courier order asks for tracking number.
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
tok = api('/api/signup', {'adult':True,'name': 'Courier Buyer', 'mobile': mob, 'password': 'secret12'})['token']
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 1300, 'height': 950}); pg.set_default_timeout(6000)
    pg.goto(B + '/admin'); pg.wait_for_timeout(900)
    pg.fill('[data-k="username"]', 'admin'); pg.fill('[data-k="password"]', 'Admin1234'); pg.click('#lgo'); pg.wait_for_timeout(1500)
    pg.goto(B + '/admin#/settings/methods'); pg.wait_for_timeout(1200)
    t = pg.text_content('#view') if pg.locator('#view').count() else pg.text_content('body')
    ok('page has 3 cards', 'Our delivery person' in t and 'Same-day express' in t and 'Courier (outside your city)' in t, t[:300])
    ok('menu has Delivery ways', pg.locator('a[href="#/settings/methods"]').count() >= 1)
    forms = pg.locator('form[data-sg="methods"]')
    c = forms.nth(2); c.locator('[data-k="feeOther"]').fill('130'); c.locator('button.p').click(); pg.wait_for_timeout(900)
    pr = forms.nth(1); pr.locator('[data-k="porterFee"]').fill('95'); pr.locator('button.p').click(); pg.wait_for_timeout(900)
    cf = json.loads(urllib.request.urlopen(B + '/conf.js').read().decode().replace('window.MPCONF=', '').rstrip(';'))
    ok('both card saves kept (no overwrite)', cf['SHIP']['courier']['feeOther'] == 130 and cf['SHIP']['porter']['fee'] == 95, cf['SHIP'])
    c.locator('[data-k="track"]').fill('http://bad'); c.locator('button.p').click(); pg.wait_for_timeout(800)
    ok('bad tracking link error shown', 'https://' in (c.text_content() or ''), c.text_content()[-300:])
    pg.screenshot(path='ashots/delivery_ways.png', full_page=True)
    # courier order
    a = {'label': 'Home', 'house': '5 Tower', 'area': 'Nariman Point', 'pin': '400021', 'city': 'Mumbai', 'how': 'type'}
    items = [{'id': 'visa', 'qi': 0, 'n': 1}]
    import subprocess
    total = int(subprocess.check_output(['node', '-e', f"const C=require('/tmp/mpt3/public/catalog.js');C.configure({json.dumps(cf)});console.log(C.totals({json.dumps(items)},{{pin:'400021',method:'courier'}}).total)"]).decode().strip())
    import uuid
    bnd = uuid.uuid4().hex; body = f'--{bnd}\r\nContent-Disposition: form-data; name="order"\r\n\r\n{json.dumps({"items": items, "total": total, "payMode": "online", "delivery": "standard", "address": a, "ship": "courier"})}\r\n--{bnd}--\r\n'.encode()
    o = json.loads(urllib.request.urlopen(urllib.request.Request(B + '/api/orders', body, {'Content-Type': 'multipart/form-data; boundary=' + bnd, 'Authorization': 'Bearer ' + tok})).read())['order']
    pg.goto(B + f'/admin#/orders/{o["id"]}'); pg.wait_for_timeout(800)
    if pg.locator('text=Leave the page').count(): pg.click('text=Leave the page'); pg.wait_for_timeout(1200)
    t = pg.text_content('body')
    ok('order shows customer chose courier', 'Customer chose' in t and 'Courier' in t and 'Tracking number' in t, t[:400])
    pg.screenshot(path='ashots/courier_order.png', full_page=True)
    br.close()
print(f'methods_admin_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗', f) for f in F]
