# Category page: tiles, "see all" and menu open #category-..., sorting, other categories, unknown category.
from playwright.sync_api import sync_playwright
B='http://localhost:3922'; P=0; F=[]
def ok(n,c,i=''):
    global P
    if c: P+=1
    else: F.append(f'{n} -> {str(i)[:200]}')
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':1280,'height':900});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/');pg.wait_for_timeout(1500)
    pg.click('.nhc[data-nhcat="Mugs & Bottles"]');pg.wait_for_timeout(800)
    ok('tile opens category page',pg.evaluate('location.hash')=='#category-mugs-and-bottles' and not pg.locator('#v-cat').is_hidden())
    ok('page starts at the top',pg.evaluate('scrollY')<10)
    ok('all mugs listed',pg.locator('#v-cat .catgrid .pc2').count()==14,pg.locator('#v-cat .catgrid .pc2').count())
    pg.select_option('#catSort','low');pg.wait_for_timeout(300);t=pg.locator('#v-cat .catgrid .pc2').first.text_content();ok('sort low to high',  '₹179' in t, t)
    pg.go_back();pg.wait_for_timeout(600);ok('back button returns home',not pg.locator('#v-home').is_hidden())
    pg.click('button.nhall >> nth=0');pg.wait_for_timeout(700);ok('see all opens category page',pg.evaluate('location.hash').startswith('#category-'))
    pg.click('.catlink >> nth=0');pg.wait_for_timeout(600);ok('other category link',pg.evaluate('location.hash').startswith('#category-') and pg.locator('#v-cat h1').count()==1)
    pg.goto(B+'/#category-nothing');pg.wait_for_timeout(900);ok('unknown category goes home',not pg.locator('#v-home').is_hidden())
    pg.click('#menuBtn');pg.wait_for_timeout(300);ok('side menu lists categories',pg.locator('#sideCats a').count()>=10)
    ok('no page errors',not errs,errs);b.close()
print(f'cat_page_test: {P}/{P+len(F)} PASS');[print('  ✗',f) for f in F]
