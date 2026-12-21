# Student offer screens (admin page, product pill, checkout block) and the editable footer areas.
import json, time, urllib.request
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:300]}')
def api(path, body, tok=None):
    h={'Content-Type':'application/json'}
    if tok: h['Authorization']='Bearer '+tok
    return json.loads(urllib.request.urlopen(urllib.request.Request(B+path, json.dumps(body).encode(), h)).read())
mob='9'+str(int(time.time()))[-9:]; api('/api/signup',{'name':'Ui Student','mobile':mob,'password':'secret12'})
with sync_playwright() as p:
    br=p.chromium.launch(); ctx=br.new_context(viewport={'width':1280,'height':900}); errs=[]
    a=ctx.new_page(); a.on('pageerror',lambda e:errs.append(str(e)))
    a.goto(B+'/admin'); a.wait_for_timeout(900); a.fill('[data-k="username"]','admin'); a.fill('[data-k="password"]','Admin1234'); a.click('#lgo'); a.wait_for_timeout(1500)
    a.goto(B+'/admin#/student-offer'); a.wait_for_timeout(1500)
    ok('admin page', a.locator('#so').count()==1 and a.locator('a[href="#/student-offer"]').count()>=1)
    ok('shop setting: every product (nothing ticked)', not a.locator('[data-sid="exam"]').is_checked())
    a.check('#so [data-k="on"]'); a.fill('#so [data-k="max"]','100'); a.click('#so button.p'); a.wait_for_timeout(1200)
    cf=json.loads(urllib.request.urlopen(B+'/conf.js').read().decode().replace('window.MPCONF=','').rstrip(';'))
    ok('saved from admin page', cf['STUDENT']['on'] and cf['STUDENT']['max']==100, cf['STUDENT'])
    a.screenshot(path='/home/claude/tests/ashots/student_admin.png', full_page=True)
    a.goto(B+'/admin#/settings/shipping'); a.wait_for_timeout(1200)
    a.fill('[data-k="areaTitle"]','Printing and delivery in Surendranagar district'); a.fill('[data-k="footAreas"]','Surendranagar city\nRatanpar\nJoravarnagar')
    a.locator('form[data-sg="shipping"] button.p').first.click(); a.wait_for_timeout(1200)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/'); pg.wait_for_timeout(1500)
    ok('footer heading from admin', pg.text_content('#ftAreaT')=='Printing and delivery in Surendranagar district', pg.text_content('#ftAreaT'))
    ar=pg.text_content('#ftAreas'); ok('footer areas from admin, no Wadhwan / Dudhrej', 'Ratanpar' in ar and 'Wadhwan' not in ar and 'Dudhrej' not in ar, ar)
    pg.goto(B+'/#product-exam'); pg.wait_for_timeout(1200)
    ok('student pill on exam photos', 'Students get 10% off' in pg.text_content('#v-product'))
    pg.goto(B+'/#product-mug'); pg.wait_for_timeout(800); ok('pill on mugs too (every product)', not pg.locator('.stupill').count()==0)
    # sign in, put exam photos in the cart, go to checkout
    pg.click('#openAcc'); pg.wait_for_timeout(200)
    if pg.locator('[data-am="login"]').count(): pg.click('[data-am="login"]')
    pg.fill('#aMob',mob); pg.fill('#aPw','secret12'); pg.click('#aGo'); pg.wait_for_timeout(1200); pg.keyboard.press('Escape')
    pg.goto(B+'/#product-exam'); pg.wait_for_timeout(1000); pg.set_input_files('#pFile','/tmp/exin/white.jpg'); pg.wait_for_timeout(1200); pg.fill('#exName','Ui Student'); pg.click('#pAdd'); pg.wait_for_timeout(800)
    pg.goto(B+'/#checkout'); pg.wait_for_timeout(1500); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    if pg.locator('input[name="how"][value="pickup"]').count(): pg.check('input[name="how"][value="pickup"]'); pg.wait_for_timeout(500)
    ok('student box at checkout', pg.locator('#stOn').count()==1, pg.text_content('#v-checkout')[:300])
    pg.check('#stOn'); pg.wait_for_timeout(500)
    ok('discount shown', 'Student discount' in pg.text_content('#v-checkout'))
    pg.fill('#stSchool','Sir J. High School'); pg.fill('#stClass','12th Science'); pg.fill('#stCity','Surendranagar')
    pg.click('#placeOrder'); pg.wait_for_timeout(800)
    ok('asks for ID card', 'ID card' in pg.text_content('#v-checkout'), '')
    pg.set_input_files('#stCard','/tmp/exin/white.jpg'); pg.wait_for_timeout(500)
    ok('details kept after adding ID card', pg.input_value('#stSchool')=='Sir J. High School')
    pg.screenshot(path='/home/claude/tests/shots/student_checkout.png', full_page=True)
    ok('no page errors', not errs, errs)
    br.close()
print(f'student_ui_test: {P}/{P+len(F)} PASS'); [print('  ✗',f) for f in F]
