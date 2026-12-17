from playwright.sync_api import sync_playwright
import openpyxl, io, os
B='http://localhost:3922';R=[]
def ok(n,c): R.append(c); print(('PASS ' if c else 'FAIL ')+n)
with sync_playwright() as p:
    b=p.chromium.launch();ctx=b.new_context(accept_downloads=True,viewport={'width':1360,'height':900});a=ctx.new_page();errs=[];a.on('pageerror',lambda e:errs.append(str(e)))
    w=ctx.new_page();w.on('pageerror',lambda e:errs.append(str(e)))
    # 1 passport footer gone
    w.goto(B+'/#product-pp');w.wait_for_timeout(1500);ok('passport: no sheets text',w.locator('.ppft').count()==0 and 'sheets ·' not in w.text_content('#v-product') and '1 sheet ·' not in w.text_content('#v-product'))
    a.goto(B+'/admin');a.wait_for_timeout(500);a.fill('[data-k="username"]','admin');a.fill('[data-k="password"]','Admin1234');a.click('#lgo');a.wait_for_timeout(1200)
    # 2 price change in product page
    a.goto(B+'/admin#/products/mug');a.wait_for_timeout(1300);a.fill('[data-qi="0"][data-qc="1"]','319');a.click('#psave');a.wait_for_timeout(1200)
    w.goto(B+'/');w.goto(B+'/#product-mug');w.reload();w.wait_for_timeout(1500);ok('admin price → website ₹319','₹319' in w.text_content('#v-product'))
    # 3 excel download
    a.goto(B+'/admin#/products');a.wait_for_timeout(1200)
    with a.expect_download() as dl: a.click('#pxDown')
    path='/tmp/prices_dl.xlsx';dl.value.save_as(path);ok('downloaded file name',dl.value.suggested_filename.startswith('MYPRINTING-prices-'));wb=openpyxl.load_workbook(path);ws=wb['Prices']
    hdr=[c.value for c in ws[1]];ok('excel has columns',hdr[:7]==['Product ID','Product name','Category','Option no','Quantity','Option label','Price (₹)'])
    rows={(r[0].value,r[3].value):r for r in ws.iter_rows(min_row=2)}
    ok('excel has mug ₹319',rows[('mug',1)][6].value==319)
    rows[('mug',1)][6].value=349;rows[('mug-heart',3)][6].value=399;rows[('mug-heart',3)][5].value='Red heart handle'
    wb['Print sizes']['B2'].value=wb['Print sizes']['B2'].value+5
    good='/tmp/prices_good.xlsx';wb.save(good)
    rows[('mug-black',1)][6].value='abc';bad='/tmp/prices_bad.xlsx';wb.save(bad)
    # bad file first
    a.click('#pxUp');a.wait_for_timeout(300);a.set_input_files('#pxFile',bad);a.click('#pxCheck');a.wait_for_timeout(1500)
    t=a.text_content('#modal');ok('bad row reported','Black photo mug' in t and 'whole number' in t);ok('no save button on mistakes',a.locator('#pxSave').count()==0)
    a.screenshot(path='ashots/px_bad.png')
    a.click('#pxBack');a.wait_for_timeout(300);a.set_input_files('#pxFile','/home/claude/myprinting/img/passport.jpg');a.click('#pxCheck');a.wait_for_timeout(600);ok('non-excel rejected','.xlsx' in a.text_content('#modal'))
    a.set_input_files('#pxFile',good);a.click('#pxCheck');a.wait_for_timeout(1500)
    t=a.text_content('#modal');ok('preview shows 4 changes','4 changes' in t);a.screenshot(path='ashots/px_preview.png')
    a.click('#pxSave');a.wait_for_timeout(1500)
    w.goto(B+'/');w.goto(B+'/#product-mug-heart');w.reload();w.wait_for_timeout(1500);ok('excel price on website','Red heart handle' in w.text_content('#v-product') and '₹399' in w.text_content('#v-product'))
    w.goto(B+'/#product-mug');w.wait_for_timeout(800);ok('mug ₹349','₹349' in w.text_content('#v-product'))
    # 4 delivery areas
    a.goto(B+'/admin#/delivery-areas');a.wait_for_timeout(1200);ok('areas page lists city','Surendranagar' in a.text_content('#app'))
    a.click('[data-mn]');a.wait_for_timeout(300);a.fill('#mf [data-k="name"]','Wadhwan');a.fill('#mf [data-k="pins"]','363030, 36303x');a.click('#mgo');a.wait_for_timeout(700)
    ok('bad pincode error','is not a pincode' in a.text_content('#modal'))
    a.fill('#mf [data-k="pins"]','363030');a.fill('#mf [data-k="fee"]','40');a.uncheck('#mf [data-k="urgent"]');a.click('#mgo');a.wait_for_timeout(900)
    a.screenshot(path='ashots/areas_list.png')
    a.click('[data-mn]');a.wait_for_timeout(300);a.fill('#mf [data-k="name"]','Limbdi');a.fill('#mf [data-k="pins"]','363421');a.uncheck('#mf [data-k="active"]');a.click('#mgo');a.wait_for_timeout(900)
    a.click('[data-mn]');a.wait_for_timeout(300);a.fill('#mf [data-k="name"]','Dup');a.fill('#mf [data-k="pins"]','363030');a.click('#mgo');a.wait_for_timeout(700);ok('duplicate pin blocked','already in' in a.text_content('#modal'));a.keyboard.press('Escape')
    cfg=w.evaluate("fetch('/conf.js').then(r=>r.text())")
    ok('config has 3 areas','Wadhwan' in cfg and 'Limbdi' in cfg)
    w.goto(B+'/');w.reload();w.wait_for_timeout(1500)
    msg=w.evaluate("[MPCAT.homeMethods('363421',0).map(m=>m.id).join(),MPCAT.homeMethods('380001',0).map(m=>m.id).join(),MPCAT.V.pin('363030'),MPCAT.areaFee('363030'),MPCAT.areaFee('363001'),MPCAT.homeMethods('363030',0).map(m=>m.id).join()]")
    print(msg);ok('area rules on website (area off = courier only, area on = own delivery)',msg[0]=='courier' and msg[1]=='courier' and msg[2]=='' and msg[3]==40 and msg[4]==20 and msg[5].startswith('local'))
    w.evaluate("MPCAT.configure({SHIP:Object.assign({},MPCAT.SHIP,{courier:Object.assign({},MPCAT.SHIP.courier,{on:false})})})")
    msg=w.evaluate("[MPCAT.V.pin('363421'),MPCAT.V.pin('380001')]")
    ok('with courier off, switched-off area is refused','do not deliver to Limbdi' in msg[0] and 'We deliver in' in msg[1])
    ok('no page errors',not errs);print(errs[:3]);b.close()
print(sum(R),'/',len(R))
