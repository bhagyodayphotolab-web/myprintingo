#!/bin/bash
# restart the test server with an empty database and sample data
pkill -f "node server.js"; sleep 0.6
cd /tmp/mpt3 && rm -rf data && (ADMIN_PASSWORD=Admin1234 PORT=3922 OTP_DEV=1 RAZORPAY_KEY_ID=rzp_test_x RAZORPAY_KEY_SECRET=sec node server.js > log.txt 2>&1 &)
for i in $(seq 1 40); do curl -s -o /dev/null localhost:3922/ && break; sleep 0.5; done; [ "$1" = "seed" ] && node /tmp/mpt3/seed.js > /dev/null
