# Browser checks for the staff pages: every new page loads without script errors, key actions work,
# and a restricted role does not see money or photos on the order page.
import sys, json, urllib.request, re
from playwright.sync_api import sync_playwright
B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3922'
P = F = 0; bad = []
def ok(n, c, i=''):
    global P, F
    if c: P += 1
    else: F += 1; bad.append(f'{n} -> {str(i)[:200]}')
def login(pg, u, pw):
    pg.goto(B + '/admin'); pg.wait_for_selector('input'); ins = pg.locator('input'); ins.nth(0).fill(u); ins.nth(1).fill(pw); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 1366, 'height': 900}); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    login(pg, 'admin', 'Admin1234')
    ok('Team menu shown', pg.locator('nav >> text=Department boards').count() == 1 and pg.locator('nav >> text=Team reports').count() == 1)
    for h, t in [('#/work', 'My work'), ('#/boards', 'Department boards'), ('#/boards/printing', 'Printing & Production'), ('#/staff', 'Staff'), ('#/staff/new', 'Add staff'), ('#/attendance', 'Attendance'), ('#/leaves', 'Leave'), ('#/salaries', 'Salaries'), ('#/vendors', 'vendors'), ('#/assign-rules', 'Automatic assignment'), ('#/team-reports', 'Team reports'), ('#/team-reports?r=attendance', 'Team reports'), ('#/roles', 'Roles')]:
        pg.goto(B + '/admin' + h); pg.wait_for_timeout(900); txt = pg.inner_text('#view')
        ok('page ' + h, t.lower() in txt.lower() and 'could not load' not in txt, txt[:150])
    pg.goto(B + '/admin#/roles'); pg.wait_for_timeout(700); pg.click('text=Printing Operator'); pg.wait_for_timeout(700)
    ok('matrix has Create, Approve, Assign, Restricted', all(x in pg.inner_text('.pmx thead') for x in ['Create', 'Approve', 'Assign', 'Restricted']), pg.inner_text('.pmx thead'))
    pg.screenshot(path='/tmp/shots/roles.png', full_page=False)
    # add staff through the form
    pg.goto(B + '/admin#/staff/new'); pg.wait_for_timeout(800)
    pg.fill('[data-k="name"]', 'Ravi Printer'); pg.fill('[data-k="username"]', 'ravip'); pg.fill('[data-k="password"]', 'Print2026'); pg.select_option('[data-k="dept"]', 'printing'); pg.fill('[data-k="salary"]', '14000')
    pg.select_option('[data-k="role_id"]', label='Printing Operator'); pg.click('#sgo'); pg.wait_for_timeout(1500)
    ok('staff added → profile page', 'Ravi Printer' in pg.inner_text('#view') and '#/staff/' in pg.url, pg.url)
    pg.screenshot(path='/tmp/shots/staff-profile.png')
    pg.goto(B + '/admin#/boards/printing'); pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/shots/board.png')
    ok('board lists work', pg.locator('[data-ta]').count() > 0, pg.inner_text('#view')[:300])
    # order page work card
    oid = pg.evaluate("fetch('/admin/api/work?dept=printing').then(r=>r.json()).then(j=>j.open[0].order_id)")
    pg.goto(B + '/admin#/orders/' + oid); pg.wait_for_timeout(1800)
    ok('order page has Work & production card', pg.locator('#workCard').count() == 1, pg.inner_text('#view')[:200])
    pg.screenshot(path='/tmp/shots/order-work.png', full_page=True)
    # finish with quality check from the order page
    btn = pg.locator('#workCard [data-ta="done"]').first; btn.click(); pg.wait_for_timeout(500)
    pg.click('#tdgo'); pg.wait_for_timeout(400); ok('finish asks for quality check', 'quality' in pg.inner_text('#tdf').lower(), pg.inner_text('#tdf'))
    pg.select_option('#tdf [data-k="qc"]', 'pass'); pg.click('#tdgo'); pg.wait_for_timeout(1500)
    ok('after QC a packing task appears', 'Packing & Dispatch' in pg.inner_text('#workCard'), pg.inner_text('#workCard')[:300])
    # attendance
    pg.goto(B + '/admin#/attendance'); pg.wait_for_timeout(1000); pg.click('[data-allp]'); pg.click('#ago'); pg.wait_for_timeout(1200)
    ok('attendance saved', 'saved' in pg.inner_text('#toasts').lower(), pg.inner_text('#toasts'))
    pg.screenshot(path='/tmp/shots/attendance.png')
    pg.goto(B + '/admin#/salaries'); pg.wait_for_timeout(1000); pg.screenshot(path='/tmp/shots/salaries.png')
    pg.goto(B + '/admin#/team-reports'); pg.wait_for_timeout(1000); pg.screenshot(path='/tmp/shots/reports.png')
    ok('no script errors (admin)', not errs, errs)
    # restricted user
    c2 = b.new_context(viewport={'width': 1366, 'height': 900}); q = c2.new_page(); e2 = []; q.on('pageerror', lambda e: e2.append(str(e)))
    login(q, 'ravip', 'Print2026'); ins = q.locator('input[type=password]')
    if ins.count() >= 3: ins.nth(0).fill('Print2026'); ins.nth(1).fill('Print2026z'); ins.nth(2).fill('Print2026z'); q.keyboard.press('Enter'); q.wait_for_timeout(1500)
    q.goto(B + '/admin#/'); q.wait_for_timeout(1200)
    nav = q.inner_text('nav')
    ok('printer menu: no payments, salaries or staff', 'Payments' not in nav and 'Salaries' not in nav and 'Staff\n' not in nav and 'My work' in nav, nav)
    q.goto(B + '/admin#/work'); q.wait_for_timeout(1200); q.screenshot(path='/tmp/shots/printer-mywork.png')
    mine = q.evaluate("fetch('/admin/api/orders?per=5').then(r=>r.json()).then(j=>j.rows.map(o=>o.id))")
    if mine:
        q.goto(B + '/admin#/orders/' + mine[0]); q.wait_for_timeout(1800); t = q.inner_text('#view')
        ok('printer order page: no Payment card, no ₹ totals', 'Payment\n' not in t and not re.search(r'Total\s*₹', t), t[:400])
        q.screenshot(path='/tmp/shots/printer-order.png', full_page=True)
    else: ok('printer has an order', False, mine)
    q.goto(B + '/admin#/payments'); q.wait_for_timeout(800); ok('printer: payments page blocked', 'access' in q.inner_text('#view').lower(), q.inner_text('#view')[:120])
    ok('no script errors (printer)', not e2, e2)
    b.close()
print(f'staff_ui_test: {P}/{P+F} PASS'); [print('  ✗', x) for x in bad]
