import re
from playwright.sync_api import sync_playwright
B='http://localhost:3922';P=0;F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:200]}')
with sync_playwright() as p:
    b=p.chromium.launch()
    for loc,exp in [('gu-IN','ગુજરાતી'),('hi-IN','हिन्दी'),('en-US','English')]:
        ctx=b.new_context(locale=loc,viewport={'width':1300,'height':900}); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.route(re.compile(r'https://(fonts|cdn|checkout).*'),lambda r:r.abort())
        pg.goto(B+'/'); pg.wait_for_timeout(2200); t=pg.text_content('body')
        if loc=='gu-IN': ok('auto Gujarati from phone', 'કેટેગરી પ્રમાણે ખરીદો' in t and pg.evaluate('MPLANG.get()')=='gu'); pg.screenshot(path='/tmp/lang_gu.png')
        if loc=='hi-IN': ok('auto Hindi from phone', 'श्रेणी के अनुसार खरीदें' in t)
        if loc=='en-US': ok('English default', 'Shop by category' in t)
        ok('no errors '+loc, not errs, errs[:2]); ctx.close()
    ctx=b.new_context(locale='en-US',viewport={'width':390,'height':844}); pg=ctx.new_page(); pg.route(re.compile(r'https://(fonts|cdn|checkout).*'),lambda r:r.abort())
    pg.goto(B+'/'); pg.wait_for_timeout(2000); pg.select_option('#langSel','gu'); pg.wait_for_timeout(500)
    ok('switch to Gujarati', 'કેટેગરી પ્રમાણે ખરીદો' in pg.text_content('body'))
    pg.goto(B+'/#product-mug'); pg.wait_for_timeout(1500); ok('product page translated', 'તમને આ પણ ગમશે' in pg.text_content('body') or 'જથ્થો' in pg.text_content('body'))
    pg.reload(); pg.wait_for_timeout(1800); ok('choice remembered', pg.evaluate('MPLANG.get()')=='gu' and pg.input_value('#langSel')=='gu')
    pg.goto(B+'/'); pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/lang_m.png')
    pg.select_option('#langSel','en'); pg.wait_for_timeout(500); ok('back to English', 'Shop by category' in pg.text_content('body') and 'કેટેગરી પ્રમાણે' not in pg.text_content('body'))
    pg.goto(B+'/#cart'); pg.wait_for_timeout(1200); pg.select_option('#langSel','hi'); pg.wait_for_timeout(500); ok('cart in Hindi', 'कार्ट' in pg.text_content('body'))
    b.close()
print(f'lang_test: {P}/{P+len(F)} PASS'); [print('  ✗',f) for f in F]
