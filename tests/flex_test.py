# Flex banner by size: price maths, eyelets question, design charge, cart/order/bill text, server checks, admin settings.
import json, time, subprocess, urllib.request
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:300]}')
with sync_playwright() as p:
    br=p.chromium.launch(); ctx=br.new_context(viewport={'width':1280,'height':900}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/#product-flex'); pg.wait_for_timeout(1500)
    ok('materials with per sq ft prices', pg.evaluate("MPCAT.product('flex').q.map(q=>q[2]+':'+q[1]).join()")=='Flex banner:15,Star flex:25,Vinyl:35')
    ok('3x2 standard flex = minimum ₹100', pg.text_content('.pbig').startswith('₹100'), pg.text_content('.pbig'))
    pg.fill('#sqW','2.33'); pg.fill('#sqH','2'); pg.wait_for_timeout(200)
    ok('2.33 ft counts as 3 ft', 'Counts as 3 × 2 ft = 6 sq ft' in pg.text_content('#sqCalc'), pg.text_content('#sqCalc'))
    pg.fill('#sqW','12'); pg.fill('#sqH','12'); pg.wait_for_timeout(200); ok('too wide is explained', 'up to 10 ft' in pg.text_content('#sqCalc'))
    pg.click('[data-sqp="6x3"]'); pg.wait_for_timeout(300); pg.click('[data-pq="1"] >> nth=0'); pg.wait_for_timeout(300)
    ok('6x3 star flex = ₹450', pg.text_content('.pbig').startswith('₹450'), pg.text_content('.pbig'))
    pg.click('#pAdd'); pg.wait_for_timeout(300); ok('eyelets must be chosen', 'Yes or No' in pg.text_content('.sqerr'))
    pg.click('[data-sqey="1"]'); pg.wait_for_timeout(300); ok('eyelets add ₹20', pg.text_content('.pbig').startswith('₹470'))
    pg.check('#sqDs'); pg.wait_for_timeout(300); pg.select_option('#pQty','2'); pg.wait_for_timeout(300)
    ok('2 banners + design once = ₹1,040', '₹1,040' in pg.text_content('#pAdd'), pg.text_content('#pAdd'))
    pg.click('#pAdd'); pg.wait_for_timeout(800)
    ok('cart line text', '6 × 3 ft (18 sq ft) · Star flex @ ₹25/sq ft · with eyelets · design by us' in pg.text_content('#v-cart'), pg.text_content('#v-cart')[:300])
    ok('cart total', pg.evaluate("MPCAT.totals(JSON.parse(localStorage.getItem('mp_cart')),{pickup:true}).sub")==1040)
    pg.reload(); pg.wait_for_timeout(1200); ok('size kept after reload', pg.evaluate("JSON.parse(localStorage.getItem('mp_cart'))[0].sz.w")==6)
    # server
    mob='9'+str(int(time.time()))[-9:]
    js=f"""(async()=>{{const B='{B}';const s=await (await fetch(B+'/api/signup',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{adult:true,name:'Flex Buyer',mobile:'{mob}',password:'secret12'}})}})).json();
const C=require('/tmp/mpt3/public/catalog.js');{{const t0=await (await fetch(B+'/conf.js')).text();C.configure(JSON.parse(t0.slice(t0.indexOf('=')+1).replace(/;\s*$/,'')))}}const go=async(items,total)=>{{const fd=new FormData();fd.append('order',JSON.stringify({{items,total,payMode:'cod',delivery:'pickup'}}));const r=await fetch(B+'/api/orders',{{method:'POST',headers:{{Authorization:'Bearer '+s.token}},body:fd}});return [r.status,await r.json()]}};
const it=[{{id:'flex',qi:1,n:2,sz:{{w:6,h:3,ey:true,ds:true}},files:[]}}],t=C.totals(it,{{pickup:true}});
const a=await go(it,t.total);const b=await go([{{id:'flex',qi:1,n:1,sz:{{w:15,h:15}},files:[]}}],100);const c=await go([{{id:'flex',qi:1,n:2,sz:{{w:6,h:3,ey:true,ds:true}},files:[]}}],t.total-50);
console.log(JSON.stringify({{a:[a[0],a[1].order&&a[1].order.items[0]],sub:a[1].order&&a[1].order.sub,b:[b[0],b[1].error],c:c[0]}}))}})()"""
    out=json.loads(subprocess.check_output(['node','-e',js]).decode().strip().splitlines()[-1])
    ok('order saved with size and amount', out['a'][0]==200 and out['a'][1]['amount']==1040 and out['a'][1]['sz']['w']==6 and 'design by us' in out['a'][1]['opt'], out['a'])
    ok('server refuses too-big size', out['b'][0]==400 and '10 ft' in out['b'][1], out['b'])
    ok('server refuses wrong total', out['c']==409, out['c'])
    # admin settings
    a=ctx.new_page(); a.goto(B+'/admin'); a.wait_for_timeout(900); a.fill('[data-k="username"]','admin'); a.fill('[data-k="password"]','Admin1234'); a.click('#lgo'); a.wait_for_timeout(1500)
    a.goto(B+'/admin#/products/flex'); a.wait_for_timeout(1500)
    ok('admin shows sell-by-size settings', a.locator('[data-k="sqft"]').is_checked() and a.input_value('[data-k="sqEyelet"]')=='20' and a.input_value('[data-k="sqMin"]')=='100')
    a.fill('[data-k="sqEyelet"]','30'); a.click('#pf button.p >> nth=0') if a.locator('#pf button.p').count() else a.click('text=Save'); a.wait_for_timeout(1500)
    cf=json.loads(urllib.request.urlopen(B+'/conf.js').read().decode().replace('window.MPCONF=','').rstrip(';'))
    fx=[x for x in cf['P'] if x['id']=='flex'][0]
    ok('admin change reaches website', fx['sqft'] and fx['sq']['eyelet']==30, fx.get('sq'))
    ok('no page errors', not errs, errs)
    br.close()
print(f'flex_test: {P}/{P+len(F)} PASS'); [print('  ✗',f) for f in F]
