# Business accounts on screen: request form, admin approve with group, business price on product page, checkout pay later + PO.
import json, time, urllib.request
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:300]}')
mob='9'+str(int(time.time()))[-9:]
urllib.request.urlopen(urllib.request.Request(B+'/api/signup',json.dumps({'name':'Ravi Shah','mobile':mob,'password':'secret12'}).encode(),{'Content-Type':'application/json'}))
with sync_playwright() as p:
    br=p.chromium.launch(); ctx=br.new_context(viewport={'width':1280,'height':900}); errs=[]
    a=ctx.new_page(); a.on('pageerror',lambda e:errs.append(str(e)))
    a.goto(B+'/admin'); a.wait_for_timeout(900); a.fill('[data-k="username"]','admin'); a.fill('[data-k="password"]','Admin1234'); a.click('#lgo'); a.wait_for_timeout(1500)
    a.goto(B+'/admin#/price-groups/new'); a.wait_for_timeout(1500)
    a.fill('#pgf [data-k="name"]','Schools'); a.fill('[data-pct="Passport & Photos"]','10'); a.click('#slAdd'); a.wait_for_timeout(300)
    a.select_option('[data-sl="0"][data-f="id"]','mug'); a.wait_for_timeout(300); a.fill('[data-sl="0"][data-f="min"]','10'); a.fill('[data-sl="0"][data-f="price"]','199')
    a.click('#pgf button.p'); a.wait_for_timeout(1500)
    ok('price group saved from admin', 'Schools' in a.text_content('body') and a.evaluate('location.hash')=='#/price-groups', a.evaluate('location.hash'))
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/'); pg.wait_for_timeout(1200)
    pg.click('#openAcc'); pg.wait_for_timeout(200)
    if pg.locator('[data-am="login"]').count(): pg.click('[data-am="login"]')
    pg.fill('#aMob',mob); pg.fill('#aPw','secret12'); pg.click('#aGo'); pg.wait_for_timeout(1500); pg.keyboard.press('Escape')
    pg.click('[data-bzopen]'); pg.wait_for_timeout(500)
    ok('request form opens from footer link', pg.locator('#bOrg').count()==1)
    pg.fill('#bOrg','Sun Rise School'); pg.select_option('#bType','School'); pg.fill('#bGstin','24ABCDE1234F1Z5'); pg.fill('#bNeed','500 ID cards'); pg.click('#bGo'); pg.wait_for_timeout(1200)
    ok('request waiting', 'checking your request' in pg.text_content('#accIn'), pg.text_content('#accIn')[:200])
    pg.keyboard.press('Escape')
    a.goto(B+'/admin#/business?status=pending'); a.wait_for_timeout(1500)
    ok('admin list shows request', 'Sun Rise School' in a.text_content('body'))
    a.click(f'[data-bz="{mob}"]'); a.wait_for_timeout(500)
    a.select_option('#bzf [data-k="status"]','active'); a.select_option('#bzf [data-k="grp"]',label='Schools'); a.check('#bzf [data-k="credit"]'); a.fill('#bzf [data-k="limit"]','5000'); a.click('#bzgo'); a.wait_for_timeout(1500)
    ok('approved in admin', 'Active' in a.text_content('body'))
    a.screenshot(path='/home/claude/tests/ashots/business.png', full_page=True)
    pg.reload(); pg.wait_for_timeout(2000)
    pg.goto(B+'/#product-mug'); pg.wait_for_timeout(1200); pg.select_option('#pQty','10'); pg.wait_for_timeout(500)
    ok('business price on product page', 'Your business price' in pg.text_content('#v-product') and '₹199' in pg.text_content('.pbig'), pg.text_content('.pbig'))
    pg.click('#pAdd'); pg.wait_for_timeout(800)
    pg.goto(B+'/#checkout'); pg.wait_for_timeout(1500); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if pg.locator('input[name="how"][value="pickup"]').count(): pg.check('input[name="how"][value="pickup"]'); pg.wait_for_timeout(500)
    t=pg.text_content('#v-checkout')
    ok('checkout shows business bill-to and pay later', 'Bill to Sun Rise School' in t and 'Pay later (monthly bill)' in t, t[:500])
    pg.fill('#bizPo','PO-55'); pg.check('input[name="pay"][value="credit"]'); pg.wait_for_timeout(300); pg.click('#placeOrder'); pg.wait_for_timeout(2500)
    ok('order placed with pay later', 'Thank you' in pg.text_content('#v-checkout') or 'Order' in pg.text_content('#v-checkout'), pg.text_content('#v-checkout')[:300])
    pg.screenshot(path='/home/claude/tests/shots/biz_done.png')
    ok('no page errors', not errs, errs)
    br.close()
print(f'biz_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗',f) for f in F]
