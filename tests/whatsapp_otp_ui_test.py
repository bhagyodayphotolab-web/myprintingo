from playwright.sync_api import sync_playwright
B='http://localhost:3922'; res=[]
def ok(n,c):res.append((n,c))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/admin/'); pg.wait_for_timeout(800)
    pg.fill('input[name=username], #u, input[autocomplete=username]','admin'); pg.fill('input[type=password]','Admin1234'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
    pg.goto(B+'/admin#/settings/notify'); pg.wait_for_timeout(1500)
    sel=pg.locator('[data-k=otpVia]'); ok('admin has the code choice',sel.count()==1)
    ok('phone id field',pg.locator('[data-k=waPhoneId]').count()==1)
    sel.select_option('whatsapp'); pg.fill('[data-k=waPhoneId]','579519398574288'); pg.fill('[data-k=waTemplate]','9')
    pg.locator('[data-sg=notify] button.p').first.click(); pg.wait_for_timeout(1200)
    pg.screenshot(path='/tmp/wa_admin.png',full_page=False)
    ok('saved toast','saved' in pg.content().lower())
    w=b.new_page(viewport={'width':400,'height':860}); w.on('pageerror',lambda e:errs.append(str(e)))
    w.goto(B+'/'); w.wait_for_timeout(1800); w.click('#openAcc'); w.wait_for_timeout(500)
    t=w.content(); ok('website says WhatsApp OTP','Sign in with WhatsApp OTP' in t)
    w.click('[data-am=otp]'); w.wait_for_timeout(300); w.fill('#aMob','9876501299'); w.click('#aGo'); w.wait_for_timeout(1500); ok('told it came on WhatsApp','We sent a 6 digit code to 9876501299 on WhatsApp' in w.content())
    w.screenshot(path='/tmp/wa_site.png')
    ok('no page errors',not errs); print(errs[:3])
    b.close()
for n,c in res: print('PASS' if c else 'FAIL',n)
