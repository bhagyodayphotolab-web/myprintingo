# Render every Posts & videos design at every size into /tmp/studio_*.jpg (visual check)
from playwright.sync_api import sync_playwright
import base64, sys
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':1400,'height':1000});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:3922/admin');pg.wait_for_timeout(900)
    pg.fill('[data-k="username"]','admin');pg.fill('[data-k="password"]','Admin1234');pg.click('#lgo');pg.wait_for_timeout(1500)
    pg.goto('http://localhost:3922/admin#/marketing-studio');pg.wait_for_timeout(3000)
    for tpl in ['spotlight','offer','category','passport','festival','delivery']:
        for size in ['post','story','wide']:
            pg.select_option('#sTpl',tpl);pg.select_option('#sSize',size);pg.wait_for_timeout(500)
            d=pg.evaluate("()=>document.getElementById('sCv').toDataURL('image/jpeg',.85)")
            open(f'/tmp/studio_{tpl}_{size}.jpg','wb').write(base64.b64decode(d.split(',')[1]))
    pg.select_option('#sTpl','spotlight');pg.select_option('#sSize','post');pg.wait_for_timeout(400);pg.screenshot(path='/home/claude/tests/ashots/studio.png')
    print('studio render errors',errs)
    b.close()
from PIL import Image
names=['spotlight','offer','category','passport','festival','delivery']
for size,(w,h) in [('post',(360,360)),('story',(240,426)),('wide',(400,210))]:
    ims=[Image.open(f'/tmp/studio_{n}_{size}.jpg').resize((w,h)) for n in names]
    sheet=Image.new('RGB',(w*3+20,h*2+10),'white')
    for i,im in enumerate(ims): sheet.paste(im,((i%3)*(w+10),(i//3)*(h+10)))
    sheet.save(f'/tmp/sheet_{size}.jpg')
