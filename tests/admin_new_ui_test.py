# Admin screens for branches, welcome offer and card photo. Usage: python3 admin_new_ui_test.py
import re
from playwright.sync_api import sync_playwright
B='http://localhost:3922';P=0;F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:200]}')
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1300,'height':900}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.route(re.compile(r'https://(fonts|cdn|checkout).*'),lambda r:r.abort())
    pg.goto(B+'/admin/'); pg.wait_for_timeout(1200); pg.fill('input[autocomplete=username], #lu, input[name=username]','admin'); pg.fill('input[type=password]','Admin1234'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
    pg.goto(B+'/admin/#/branches'); pg.wait_for_timeout(1200); pg.click('#brAdd'); pg.wait_for_timeout(400)
    pg.fill('#brf [data-k=name]','MYPRINTING Rajkot'); pg.fill('#brf [data-k=city]','Rajkot'); pg.fill('#brf [data-k=pins]','360001\n360002'); pg.click('#brGo'); pg.wait_for_timeout(1200)
    ok('branch added on screen', 'MYPRINTING Rajkot' in pg.text_content('main') if pg.locator('main').count() else 'MYPRINTING Rajkot' in pg.text_content('body'))
    pg.screenshot(path='/tmp/adm_branches.png',full_page=True)
    pg.goto(B+'/admin/#/users'); pg.wait_for_timeout(1200); pg.click('[data-un]'); pg.wait_for_timeout(500); ok('user form has branch', pg.locator('#uf [data-k=branch_id]').count()==1); pg.keyboard.press('Escape')
    pg.goto(B+'/admin/#/welcome-offer'); pg.wait_for_timeout(1200); pg.click('#wo [data-k=on]') if pg.locator('#wo [data-k=on]').count() else None
    pg.fill('#wo [data-k=pct]','10'); pg.click('#wo button.p'); pg.wait_for_timeout(1200); ok('welcome saved', 'Running' in pg.text_content('body')); pg.screenshot(path='/tmp/adm_welcome.png',full_page=True)
    pg.goto(B+'/admin/#/orders'); pg.wait_for_timeout(1500); ok('orders page has branch chips', 'MYPRINTING Rajkot' in pg.text_content('body'))
    ok('no page errors', not errs, errs[:3]); b.close()
print(f'admin_new_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗',f) for f in F]
