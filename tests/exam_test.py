# NEET / JEE exam photos: product page, cart text, order with photo, admin box (original, edited upload, undo, print files).
import json, time, subprocess, urllib.request, os
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:300]}')
with sync_playwright() as p:
    br=p.chromium.launch(); ctx=br.new_context(viewport={'width':1280,'height':900},accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/'); pg.wait_for_timeout(1200)
    ok('product listed in Passport & Photos', pg.evaluate("MPCAT.product('exam').cat")=='Passport & Photos')
    pg.goto(B+'/#product-exam'); pg.wait_for_timeout(1200)
    ok('combo price ₹100, passport ₹50, postcard ₹50', pg.evaluate("MPCAT.product('exam').q.map(q=>q[1]).join()")=='50,50,100')
    ok('checklist shown', 'Both ears clearly visible' in pg.text_content('#v-product') and 'Shoulders visible' in pg.text_content('#v-product'))
    pg.click('#pAdd'); pg.wait_for_timeout(400); ok('photo needed', 'add your photo' in pg.text_content('.upw [role="alert"]'), pg.text_content('.upw [role="alert"]'))
    pg.set_input_files('#pFile','/tmp/exin/white.jpg'); pg.wait_for_timeout(1500)
    ok('white photo gives no background warning', 'background' not in (pg.text_content('#exWarn') or ''), pg.text_content('#exWarn'))
    pg.set_input_files('#pFile','/tmp/exin/blue.jpg'); pg.wait_for_timeout(1500)
    ok('one photo only (new one replaces old)', pg.locator('.flist li').count()==1)
    ok('blue background warned', 'white' in (pg.text_content('#exWarn') or ''))
    pg.click('#pAdd'); pg.wait_for_timeout(400); ok('name needed', 'name' in pg.text_content('.upw [role="alert"]').lower())
    pg.fill('#exName','Ravi 123'); pg.click('#pAdd'); pg.wait_for_timeout(300); ok('no numbers in name', 'letters only' in pg.text_content('.upw [role="alert"]'))
    pg.fill('#exName','Ravi Patel'); pg.wait_for_timeout(300)
    ok('both previews in combo', pg.locator('#exPP').count()==1 and pg.locator('#exPC').count()==1)
    pg.evaluate('window.scrollTo(0,0)'); pg.wait_for_timeout(300); st=pg.locator('#v-product .stagebox .stg').first.bounding_box(); pg.mouse.move(st['x']+st['width']*.3,st['y']+st['height']*.4); pg.mouse.move(st['x']+st['width']*.35,st['y']+st['height']*.42); pg.wait_for_timeout(300)
    ok('hover zoom shows the drawn preview', pg.locator('.hzpane img').count()>=1)
    pg.mouse.move(2,2)
    pg.select_option('#exExam','JEE Main'); pg.click('#pAdd'); pg.wait_for_timeout(800)
    t=pg.evaluate("JSON.parse(localStorage.getItem('mp_cart'))[0].txt")
    ok('cart line carries exam, name and date', t.startswith('Exam: JEE Main · Name on photo: Ravi Patel · Photo date: '), t)
    ok('no page errors (site)', not errs, errs)
    # order through the API with the photo
    mob='9'+str(int(time.time()))[-9:]
    js=f"""
const B='{B}';(async()=>{{const j=async(p,b,t)=>{{const r=await fetch(B+p,{{method:'POST',headers:Object.assign({{'Content-Type':'application/json'}},t?{{Authorization:'Bearer '+t}}:{{}}),body:JSON.stringify(b)}});return r.json()}};
const s=await j('/api/signup',{{adult:true,name:'Exam Buyer',mobile:'{mob}',password:'secret12'}});const C=require('/tmp/mpt3/public/catalog.js');
const items=[{{id:'exam',qi:2,n:1,txt:'Exam: NEET (UG) · Name on photo: Ravi Patel · Photo date: 10.12.2026',files:['white.jpg']}}],t=C.totals(items,{{pickup:true}});
const fd=new FormData();fd.append('order',JSON.stringify({{items,total:t.total,payMode:'cod',delivery:'pickup'}}));fd.append('files',new Blob([require('fs').readFileSync('/tmp/exin/white.jpg')],{{type:'image/jpeg'}}),'white.jpg');
const r=await fetch(B+'/api/orders',{{method:'POST',headers:{{Authorization:'Bearer '+s.token}},body:fd}});const o=await r.json();console.log(JSON.stringify({{id:o.order&&o.order.id,total:o.order&&o.order.total,err:o.error}}))}})();"""
    out=json.loads(subprocess.check_output(['node','-e',js]).decode().strip().splitlines()[-1])
    ok('order placed with photo', out.get('id'), out)
    oid=out.get('id')
    a=ctx.new_page(); a.on('pageerror',lambda e:errs.append(str(e)))
    a.goto(B+'/admin'); a.wait_for_timeout(900); a.fill('[data-k="username"]','admin'); a.fill('[data-k="password"]','Admin1234'); a.click('#lgo'); a.wait_for_timeout(1500)
    a.goto(B+f'/admin#/orders/{oid}'); a.wait_for_timeout(2500)
    box=a.locator('[data-exi="0"]')
    ok('admin exam box', box.count()==1 and 'NEET (UG)' in box.text_content() and "original" in box.text_content(), box.text_content()[:200] if box.count() else '')
    ok('name and date read from the order', a.input_value('#exN0')=='Ravi Patel' and a.input_value('#exD0')=='2026-12-10')
    with a.expect_download() as d: a.click('#exP0')
    pth=d.value.path(); w,h=[int(x) for x in subprocess.check_output(['python3','-c',f"from PIL import Image;print(*Image.open('{pth}').size)"]).decode().split()]
    ok('passport sheet is 300 DPI 4x6', (w,h)==(1800,1200), (w,h))
    with a.expect_download() as d: a.click('#exC0')
    pth=d.value.path(); w,h=[int(x) for x in subprocess.check_output(['python3','-c',f"from PIL import Image;print(*Image.open('{pth}').size)"]).decode().split()]
    ok('postcard is 300 DPI 4x6 portrait', (w,h)==(1200,1800), (w,h))
    with a.expect_download() as d: box.locator('a', has_text='Original photo').click()
    ok('original photo downloads', os.path.getsize(d.value.path())==os.path.getsize('/tmp/exin/white.jpg'))
    a.set_input_files('#exU0','/tmp/exin/blue.jpg'); a.wait_for_timeout(2500)
    ok('edited photo saved', 'Edited' in a.locator('[data-exi="0"]').text_content() and a.locator('#exO0').count()==1, a.locator('[data-exi="0"]').text_content()[:300])
    a.click('#exO0'); a.wait_for_timeout(2000)
    ok('back to original', "original" in a.locator('[data-exi="0"]').text_content() and a.locator('#exO0').count()==0)
    a.screenshot(path='/home/claude/tests/ashots/exam_admin.png', full_page=True)
    ok('no page errors', not errs, errs)
    br.close()
print(f'exam_test: {P}/{P+len(F)} PASS'); [print('  ✗',f) for f in F]
