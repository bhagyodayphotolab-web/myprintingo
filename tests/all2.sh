#!/bin/bash
# every suite, each on a fresh server where it needs one
cd /home/claude/tests
run(){ echo "== $1"; shift; "$@" 2>&1 | grep "PASS\|✗" | tail -12; }
./fresh.sh; run api timeout 150 node api_test.js
./fresh.sh; run ui timeout 300 python3 ui_test.py
run demo timeout 200 python3 demo_test.py
./fresh.sh seed; run admin_api_test.js timeout 200 node admin_api_test.js
for t in methods_test.js student_test.js biz_test.js besnu_test.js welcome_test.js branch_test.js rider_test.js payments_test.js; do ./fresh.sh; run $t timeout 200 node $t; done
./fresh.sh seed; run admin_ui_test.py timeout 400 python3 admin_ui_test.py http://localhost:3922
for t in catalog_admin_test.py shr_test.py ft_admin_test.py theme_test.py coupon_ui_test.py admin_prices_areas_test.py methods_ui_test.py methods_admin_ui_test.py round7_test.py cat_page_test.py exam_test.py student_ui_test.py flex_test.py besnu_ui_test.py lang_test.py admin_new_ui_test.py; do ./fresh.sh seed; run $t timeout 300 python3 $t; done
./fresh.sh; run biz_ui_test.py timeout 300 python3 biz_ui_test.py
echo ALLDONE
