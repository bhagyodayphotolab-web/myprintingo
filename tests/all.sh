#!/bin/bash
cd /home/claude/tests
./fresh.sh; echo "== website API";   timeout 150 node api_test.js 2>&1 | grep "PASS\|✗"
./fresh.sh; echo "== website browser"; timeout 300 python3 ui_test.py 2>&1 | grep "PASS\|✗"
echo "== preview (demo)"; timeout 200 python3 demo_test.py 2>&1 | grep "PASS\|✗"
./fresh.sh seed; echo "== admin API"; timeout 200 node admin_api_test.js 2>&1 | grep "PASS\|✗"
