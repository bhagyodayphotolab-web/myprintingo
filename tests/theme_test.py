from playwright.sync_api import sync_playwright
B='http://localhost:3922';R=[]
def ok(n,c): R.append(c); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch();w=b.new_page(viewport={'width':1366,'height':860});errs=[];w.on('pageerror',lambda e:errs.append(str(e)))
    col=lambda: w.evaluate("getComputedStyle(document.getElementById('cartBtn')).backgroundColor")
    w.goto(B+'/#home');w.wait_for_timeout(1500);c1=col();ok('navy+orange by default',c1=='rgb(224, 112, 15)');print(c1)
    a=b.new_page(viewport={'width':1360,'height':900});a.goto(B+'/admin');a.wait_for_timeout(500);a.fill('[data-k="username"]','admin');a.fill('[data-k="password"]','Admin1234');a.click('#lgo');a.wait_for_timeout(1200)
    a.goto(B+'/admin#/settings/site');a.wait_for_timeout(1200)
    ok('theme choice in admin',a.locator('[data-k="theme"]').count()==1)
    a.select_option('[data-k="theme"]','green');a.locator('button',has_text='Save').first.click();a.wait_for_timeout(1200)
    w.goto(B+'/');w.reload();w.wait_for_timeout(1500);c2=col();ok('old green theme back',c2=='rgb(12, 131, 31)');print(c2)
    a.select_option('[data-k="theme"]','navy');a.locator('button',has_text='Save').first.click();a.wait_for_timeout(1200)
    w.reload();w.wait_for_timeout(1500);ok('navy again',col()=='rgb(224, 112, 15)')
    ok('no page errors',not errs);print(errs[:2]);b.close()
print(sum(R),'/',len(R))
