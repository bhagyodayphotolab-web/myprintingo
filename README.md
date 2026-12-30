> **Deploy:** see [DEPLOY.md](DEPLOY.md) (GitHub Actions → SSH → `deploy/deploy.sh`). Copy `settings.env.example` to `settings.env` on the server; it is never committed.

# MYPRINTINGO — online store and admin panel

One Node.js server runs two separate apps that share one database:

| App | Address | Who uses it |
|---|---|---|
| Customer website | `https://your-site/` | Customers: browse, upload photos, order, pay, track |
| Admin panel | `https://your-site/admin` | You and your staff: run the whole shop |

Everything you change in the admin panel (products, prices, offers, coupons, delivery charge, contact details, home page, pages, shop open/closed) shows on the website at once. No file editing needed.

## Files

```
server.js        customer API: login, OTP, addresses, orders, uploads, payments, quotes
store.js         products, categories, masters, coupons, pages and settings in the database
admin.js         admin API: admin login, roles and permissions, activity log, all admin modules
admin-ui/        admin panel app (index.html, app.css, core.js, pages.js)
public/          customer website (index.html, catalog.js, img/), plus uploads/ for admin pictures
tests/           automated tests (see the end)
data/            created on first run: database (myprinting.db), customer photos. BACK THIS UP.
```

## 1. Install and run

Needs **Node.js 18 or newer** on a VPS (Ubuntu). Shared cPanel/PHP hosting will not run it.

```bash
npm install
ADMIN_PASSWORD='choose-a-strong-one' PORT=3000 npm start
```

Keep it running after restarts with pm2:

```bash
npm install -g pm2
ADMIN_PASSWORD='choose-a-strong-one' PORT=3000 pm2 start server.js --name myprinting
pm2 save && pm2 startup
```

Put **Nginx + free Let's Encrypt SSL** in front. HTTPS is required (payments, map location and the secure admin cookie need it). Large photo uploads need this in the Nginx `server {}` block:

```
client_max_body_size 3000M;
proxy_read_timeout 600s;
```

On the first run the database is filled with the current website data (13 products, prices, offers, pages), so the site looks the same as before.

## 2. First sign-in to the admin panel

Open `/admin`, username **admin**, password = the `ADMIN_PASSWORD` you started with.
If you started without it, a temporary password is printed once in the server log and you must change it at first sign-in.

Then, in this order:
1. **Settings › Website & brand**: name, GSTIN, contact numbers, address, social links, logo.
2. **Settings › Shipping & delivery**: delivery charge, city, pincode start, studio map point, shop hours.
3. **Settings › Payment methods**: Razorpay Key ID and Key Secret (from Razorpay › Settings › API keys), then switch on online payment. Webhook URL: `https://your-site/api/pay/webhook`.
4. **Settings › Notifications**: email for new orders (SMTP; for Gmail use an App Password) and the Fast2SMS key for OTP sign-in.
5. **Pages**: replace the sample Terms, Privacy, Refund and Delivery text. Razorpay checks these pages.
6. **Products**: check every price. Prices marked sample earlier (shraddhanjali, acrylic, customized frame) must be set.
7. **Admin users**: add your staff with a suitable role.

## 3. What the admin panel does

- **Dashboard**: orders, revenue, customers, products, waiting/processing/completed/cancelled, revenue chart, orders by status, best sellers, payment and delivery mix, recent orders and customers, low stock, alerts. Every card, chart bar, slice and alert opens the matching filtered list.
- **Orders**: filter by status, payment, delivery, date, product or customer; search; sort; pages; tick and change status in bulk; CSV export. Order page: items, customer photos to download, history, staff notes, status and delivery person, payment details, Razorpay or manual refunds, cancel (puts stock back), A4 and thermal bills.
- **Customers**: search, filter, CSV export, profile with orders and addresses, staff note, block/unblock (blocked customers are signed out and cannot order), sign out all devices.
- **Bulk quotes**: requests from the home page form, status (new, contacted, price sent, won, lost), notes, bulk actions, CSV.
- **Products**: add, edit, hide, delete (products with old orders are kept hidden for records), photos (up to 8), price options, category and sub-category, brand, unit, badge, colour, HSN, “Start here” featuring, popular, urgent and quick delivery, stock tracking with low-stock alerts.
- **Catalog masters**: categories and sub-categories (menu and home tiles), brands, units, attributes, print sizes and prices.
- **Frame themes** (Catalog → Frame themes): upload a PNG frame with a see-through middle, tick the products that offer it, and customers see their own photo inside that frame on the product page and pick it before adding to cart. The photo window is found by itself after upload and can be fine-tuned with a live preview. Four starter themes are included (Classic black, Golden ornate, Natural oak, Floral pastel). Tick “Shraddhanjali photo” on a theme to offer it as a frame there too.
- **Shraddhanjali photo**: customers pick a design theme (Marigold, White rose, Diya glow, Royal maroon, Sandal simple) and a frame, type the name and dates, and see the finished photo live. The “A4 print only” pack has no frame; tapping a frame switches to the A4 pack with frame. Theme and frame are saved on the order.
- **Marketing**: automatic offers, coupon codes (percent or rupees, minimum order, dates, total and per-customer limits; customers enter them in the cart), home page headline, top bar, scrolling line and slideshow.
- **Pages**: information pages shown in the website footer.
- **Settings**: website and brand, contact, social, shipping, payment, tax and invoice, notifications, shop open/closed, photo keep days.
- **Admin users, Roles & permissions**: any number of staff; roles with View / Add / Edit / Delete / Export / Manage per area. Permissions are checked by the server on every request, not only hidden in the menu. Super Admin always has full access and the last Super Admin cannot be removed.
- **Activity log**: every change, sign-in and failed sign-in with who, when and from which IP; filter and CSV.
- **Global search** (top bar), **notifications** (bell), breadcrumbs, confirmation before critical actions, warning before leaving unsaved changes, works on phone, tablet and desktop.

## 4. Security notes

- Admin sign-in is separate from customer sign-in. Passwords are stored as bcrypt hashes; admin passwords need 8+ characters with letters and numbers.
- 5 wrong passwords lock an admin account for 15 minutes; sign-in attempts are also limited per device.
- Admin sessions use an HttpOnly, SameSite=Strict cookie, end after 2 hours idle or 12 hours, and every change needs a special header (blocks cross-site requests).
- Razorpay and SMTP secrets are never shown again after saving and never sent to the website.
- Uploaded pictures are checked by their content (JPG, PNG, WebP, GIF only, 5 MB each).
- Customer photos are deleted automatically after the keep time (Settings › General).

## 5. Backups

Copy the `data/` folder (database and photos) and `public/uploads/` (product and banner pictures) every day, for example with a cron job to another disk or cloud storage.

## 6. Tests

```bash
# start a test server on port 3922 with an empty data folder, then:
node tests/api_test.js http://localhost:3922          # website server checks
node tests/admin_api_test.js http://localhost:3922    # admin API: permissions, validation, changes reaching the website
python3 tests/ui_test.py http://localhost:3922        # website in a real browser (needs: pip install playwright)
python3 tests/admin_ui_test.py http://localhost:3922  # admin panel in a real browser
```

The admin tests expect the server started with `ADMIN_PASSWORD=Admin1234` and some orders in the database.

## Catalogue (December 2026)

- 75 products in 11 categories: Passport & Photos, Mugs & Bottles, Pillows & Bedsheets, Frames, Acrylic & Wooden Gifts, Clocks & Calendars, Apparel, Kids & School, Gifts, Office & Corporate, Signage.
- 62 products were added from the Plezer Digital catalogues (including magic pillow, curtain and piggy bank). Their prices and delivery days are estimates: check each one in Admin → Products.
- HSN codes for the new products are empty. Fill them in before printing GST bills.
- Existing databases get the new categories and products once, on the next start. Products you deleted are not brought back.
- Each product has a "Delivery time (days)" field. 1 means ready by tomorrow evening.
- Add, rename or delete categories in Admin → Catalog → Categories. Add, edit, hide or delete products in Admin → Products.

## Colours

- The website uses the brand colours navy blue (#13294B), orange (#F28C28) and white.
- To go back to the old green theme: Admin → Settings → Website and brand → Website colours → "Green and yellow (old theme)". Switch back the same way.
- Light and dark: the website follows the phone or computer setting ("System"). Customers can pick Light or Dark from the sun/moon button in the header, or under Appearance in the side menu on phones. Their choice is remembered on that device.
- A copy of the website file before this change is kept in backup/index.green-theme-backup.html.

## Product views

- Zoom: every product page has a Zoom button. It opens a full-screen view with + / − buttons, mouse-wheel and finger-pinch zoom, drag to move, double-tap, and Esc to close.
- 360° turn: all mugs and bottles (photo, inside colour, black, silver, golden, magic, kids plastic, heart handle, couple, tea, wooden mug, sipper, sport and smart bottle). Each has its own shape, colour, handle or lid. The magic mug has a "Pour hot tea" button that brings the photo out.
- 3D tilt: flat products (frames, acrylic and wooden gifts, clocks, calendars, keychains, covers, pillows and more) have a 3D button. Drag to tilt, double-tap to reset; arrow keys work too.
- Favourites: the heart on every card and product page; the heart in the header opens the saved list (kept on that device).

## Product photos

- 106 photos from the Plezer catalogues are on 62 products (files in public/img/p). The first photo is the main picture.
- Mugs and bottles show the real photo first, with a "360°" button to turn the mug with the customer's own photo.
- Where a photo matches an option (colour, design, shape, size), choosing that option shows its photo.
- Change, reorder or delete photos in Admin → Products → open the product → Photos. Existing databases get these photos once, only for products that had no photo.

## Prices

- Change a price in Admin → Products → open the product → Prices and options. The website shows it at once.
- Many prices at once: Admin → Products → "Download prices (Excel)", change the yellow cells, then "Upload prices (Excel)". You see every change first; nothing is saved while the file has a mistake. Print sizes have their own sheet in the same file.
- Every Excel change is written to the audit log.

## Delivery areas

- Admin → Settings → Delivery areas. Each area has a name, pincodes (full 6 digits, or the first digits to cover many), its own delivery charge (or the normal one), whether urgent delivery is allowed, and an optional map circle.
- Switch an area off to stop home delivery there; customers there can still pick up from the studio.
- A customer's pincode must be in an area that is switched on. When two areas match, the more exact pincode wins (363030 beats 363).
- Existing installs start with one area made from the old city settings.

## Delivery ways (courier, Porter, own delivery, pickup)

- Admin → Settings → Delivery ways. Three cards, each saved on its own:
  - **Our delivery person**: name customers see, note, free above an order amount. Its charge comes from Shipping and delivery / Delivery areas. Urgent delivery works only with this way.
  - **Porter / Rapido**: on/off, charge, free above, cash on delivery yes/no, note. Offered only for pincodes in switched-on delivery areas.
  - **Courier**: on/off, All India or Only Gujarat, charge in Gujarat (pincodes 36–39) and in other states, free above, days to reach in each, cash on delivery yes/no, tracking link with `{no}`, note. Offered only for pincodes outside your delivery areas.
- Studio pickup stays on/off in Shipping and delivery; its name is set here.
- With courier on, customers outside the city can save an address. They must type the city/town.
- The server checks the chosen way, its charge and cash on delivery again, so prices cannot be changed in the browser.
- Courier orders: in the order page add the courier company and tracking number before marking “Out for delivery”. The customer sees “Sent by courier” with the tracking number (and link).
- Bills: orders sent outside Gujarat show IGST instead of CGST + SGST, and the bill shows the delivery way and courier tracking number. Check with your CA that this matches how you file GST.
- Website texts (top bar, home, product page, cart, FAQ, footer) follow these settings by themselves.
- Starting charges (Porter ₹80, courier ₹60 Gujarat / ₹100 other states, free above ₹999) are only examples. Set your own.

## Round 7 additions

- **Help number** +91 96874 24555 at the top of every page (Admin → Contact changes it). Old sample numbers are replaced once on upgrade.
- **Logo** always opens the first page and scrolls to the top. The "A Brand operated by ADRITI ENTERPRISE" line sits on its own small line.
- **Address**: pincode, city/town (with suggestions), state (filled from the pincode, can be changed) and country (India). The server checks the state against Gujarat pincodes, since GST depends on it.
- **Delivery companies are private**: customers see neutral names ("Same-day express", "Courier"). Admin → Delivery ways keeps the company lists (with tracking links). On each order you pick the company; customers see only the tracking number and a Track button. Company names typed into public names or notes are refused.
- **Customer bill**: Admin → Tax and invoice → "Bill customers see on the website": thermal only (default), A4 only, or both.
- **Sign up like Amazon**: name, mobile, optional email, password (6+ characters), then the mobile number is checked with an SMS code (needed once SMS is set up). Admin customer page shows the email and "Mobile verified".
- **Classic zoom**: on computers, move the mouse over a product picture to see a lens and an enlarged view beside it. Phones: tap Zoom and pinch.
- **Help box** (bottom right): answers prices, delivery, urgent passport, timing, address, payment and order tracking from your own settings, in English, Gujarati or Hindi words, and hands over to WhatsApp. It does not use any paid AI service.
- **Posts & videos** (Admin → Marketing): Instagram/Facebook posts, stories and banners plus 15-second videos (MP4 in Chrome) from your products, prices and offers, with ready captions. Photos that show other companies' logos or cartoon characters are never used.

## NEET / JEE exam photos

- Product "NEET / JEE exam photos" in Passport & Photos: 8 passport photos ₹50, 2 postcard photos (4×6) ₹50, combo 8 + 2 ₹100 (change in Products).
- The customer uploads one photo, picks the exam (NEET, JEE Main, CUET, other), types the name and the photo date. Name and date are printed on a white strip under each photo. A checklist (both ears, shoulders, white background…) and automatic warnings (not white background, too small, landscape) help them send a good photo.
- Order page → "Exam photos" box: download the original photo, upload an edited photo (JPG/PNG, up to 20 MB) or go back to the original, fix the name/date/zoom/position for printing, and download print files at 300 DPI: passport sheet (4×6, 8 photos of 35×45 mm) and postcard (4×6 portrait).
- Shared drawing code: public/exam-photo.js. Existing shops get the product once on upgrade, right after passport photos.

## Student offer

- Admin → Marketing → Student offer: on/off, discount %, most discount per order, smallest order, times a month per customer, start/end dates, ID card photo needed or not, with the bigger-order offer or not, with coupons or not, banner text, and which categories/products (exam photos by default).
- Website: a "🎓 Students get N% off" note on offer products; at checkout "I am a student" asks for student name, school/college, class/course, city and the ID card photo. The discount shows on the bill as "Student discount".
- The server checks all rules again (dates, products, monthly limit, coupon rule, ID card).
- Order page: "🎓 Student offer" card with the details and the ID card photo, and "ID card is fine" / "ID card not valid" buttons. Orders list has a "Student orders" chip; the Student offer page shows this month's orders and discount.

## Footer areas

- Settings → Shipping and delivery: "Footer heading" and "Areas listed in the footer" (one per line). Empty = defaults.

## Banners sold by size (per sq ft)

- Any product can be "Sell by size" (Products → edit → Sell by size). Its price options become materials, priced per sq ft (Flex banner ₹15, Star flex ₹25, Vinyl ₹35 to start).
- The customer types width × height in feet (or taps 3×2, 4×3, 6×3, 8×4, 10×5). Each side counts in whole feet, rounded up: 2.33 ft = 3 ft.
- Price per banner = sq ft × rate, at least the minimum charge (₹100), plus eyelets if the customer says yes (₹20). "Design by us" (₹100) is charged once per order line.
- Largest size: shorter side up to 10 ft, longer side up to 50 ft (change per product).
- Cart, bills and the admin order show e.g. "6 × 3 ft (18 sq ft) · Star flex @ ₹25/sq ft · with eyelets". The server works the price out again.
- Existing shops: the old flex banner (pack prices) switches to this once, unless its prices were already changed.

## Business accounts (schools, colleges, factories, companies)

- Website: footer link "For schools, colleges & companies" and account menu → Business account. A signed-in customer sends org name, kind, contact, city, GST number (optional) and what they need. Normal prices apply until approved.
- Admin → Sales → Business accounts: approve / reject / block requests, choose the price group, allow "Pay later" with a limit, or add an account directly by mobile number (they sign in with OTP or "Forgot password").
- Admin → Sales → Business prices: price groups with % off per category and special prices from a quantity up (for banners sold by size the price is per sq ft). Special prices win over the % off.
- Products → "Who can see this product": everyone, or only chosen price groups (hidden from the public site and refused for others by the server).
- Checkout for an approved account: business prices, "Bill to" with GSTIN, optional PO number, and "Pay later (monthly bill)" within the limit. Bills show the organisation, GSTIN and PO. Order page: "Money received" for pay later orders.

## Online Besnu / Shraddhanjali cards (`/besnu.html`)
- Customers make the card in the browser: 22 Gujarati designs, live preview, photo move/zoom, optional tithi (worked out from the date, can be typed over), every heading on the card can be changed.
- Sizes: phone full screen 9:16 (HD 1440×2560), phone post 3:4, and print A4 / A5 / 5×7 / 4×6 / custom with 300 DPI PNG + PDF.
- The preview carries a light watermark. Download opens only after payment (Razorpay), or when the admin marks the card paid / free, or when "Pay before download" is off.
  The card is drawn in the browser, so a person who knows browser developer tools could still get around it; the watermark and the server check stop normal copying and screenshots.
- A paid card stays open for the same person (name + date of passing); small corrections are free, a different name starts a new card.
- Admin: Marketing → Besnu cards (online): price, on/off, pay before download, watermark text, which designs show, how long photos are kept, list of cards with Mark paid / Make free / Open & edit / Delete.
- Files: `besnu.js` (server), `public/besnu.html`, `public/img/besnu/` (frame and diya pictures). Cards are in table `besnu_cards`, photos in `data/besnu/`.
- Frame pictures: the 4 oval/lamp frames and the diya pictures were supplied by the shop. Check that you have the right to use each one (some came from stock sites) before going live.

## Website language
- Language menu in the header: Auto (follows the phone), English, ગુજરાતી, हिन्दी. The choice is remembered.
- Words are in `public/i18n.js` (list `W` and patterns `PAT`). Add more lines there to translate more of the site. Product names stay as typed in the admin.

## Welcome offer (first order)
- Admin: Marketing → Welcome offer (first order): on/off, % (1–50), most discount, smallest order, with coupon or not, website text.
- A customer who signs up with a mobile number gets it on the first order only; the server checks there is no earlier order (cancelled ones do not count). Shown on the cart, checkout, order and both bills.

## Coupons on Besnu cards
- Coupons from Marketing → Coupons also work on online cards (box on the download step). A coupon that brings the price to ₹0 unlocks the card.

## Branches (franchise)
- Admin: Settings → Branches (franchise). Each branch has a city and pin codes, owner, phone, email for new orders and an owner share % (shown in reports).
- New orders whose pin code (or city) belongs to a branch go to that branch; others stay with the head office. The head office can move any order from its order page.
- Add branch staff in Admin users with the role “Branch manager” and their branch: they see only their branch's orders and dashboard.
- The Branches page shows, per branch, today's orders, this month's orders and sales, open and delivered orders, and staff.

## Delivery app (own riders, like Rapido / Blinkit)
- Admin → Sales → Delivery riders has three tabs: **Riders**, **Live map**, **Delivery app settings**.
- Riders: add a rider, "Send app link" sends their private link on WhatsApp (`/rider.html?k=...`). "New link" stops the old one. The list shows who is online, open orders, deliveries and pay today, cash with each rider ("Cash received") and pay owed to each rider ("Mark paid"). "Deliveries" shows every delivery with km, rider pay, cash or UPI and the parcel photo (kept 60 days).
- Rider app: the rider adds it to the home screen, taps **Online** (location on, screen stays on, notifications allowed). When an order reaches the step set in settings (default: packed and ready; urgent orders as soon as confirmed), the nearest free online rider gets an offer that rings with a countdown: pay, cash to collect, pickup and drop area (no house number before accepting). Accept, or Skip / time over → next rider. Then: To studio → Picked up → map, Call, WhatsApp, Google Maps → Reached → customer's 4-digit code, Cash taken or UPI (QR with the amount, money goes to the shop's UPI id), parcel photo → Delivered. "Could not deliver" sends it back to Ready with a reason. Earnings tab: today, 7 days, month, still to be paid.
- Notifications reach the phone even when the app is in the background (web push; keys are made automatically and stored in the database).
- Settings: automatic offers on/off, offer step, seconds to accept, distance limit, orders at once, cash limit, rider pay (per delivery + per km after N km + urgent extra), live map for customers, speed for "arriving in N min", how often location is sent, parcel photo (off / optional / required), shop UPI id.
- Rider pay uses the distance from the studio to the customer's map pin (straight line × 1.3). Addresses typed without a map pin get the base pay only.
- Customer order page: while the order is on the way it shows "Arriving in about N min" or "Your rider is at the door", the rider on a live map, a call button and the delivery code.
- The admin order page shows who has the offer, or lets you give the order by hand, and after delivery the rider pay, UPI amount and parcel photo.
- Maps use OpenStreetMap (free, no key). Navigation opens Google Maps on the rider's phone.
- Rider app language: Gujarati, Hindi or English, chosen on the first screen and changed any time in Profile (saved on the phone and for the rider).
- Joining (like quick-commerce rider apps): `/rider.html` → language → welcome (pay per delivery) → "Join as a rider": 1) mobile + SMS code, 2) full name, selfie, area, emergency contact, 3) vehicle (bike, scooter, electric scooter, cycle), vehicle number, driving licence number and photo (not for cycle), Aadhaar or other ID photo, 4) UPI id for pay, work time, rider rules. Then a waiting screen; when the shop approves, the app opens by itself.
- Admin → Delivery riders → Applications: photos, details, whether the number was checked by SMS, Call / WhatsApp, Approve or Reject with a reason (the applicant sees it). The bell shows new applications. Settings has "People can apply to become riders". Document photos are only for signed-in admins.
- "I am already a rider": mobile + SMS code logs in on a new phone. Without an SMS key (Fast2SMS) applications still work without the code (call the person before approving) and riders use the link from the shop.
- Sample of the joining screens: `/rider.html?demo=join` (nothing is sent; code 123456).
- Tests: `tests/delivery_app_test.js` (47), `tests/delivery_app_ui_test.py` (22), `tests/rider_join_test.js` (34), `tests/rider_join_ui_test.py` (25).

## Brand name
The brand is MYPRINTINGO (www.myprintingo.com). On first start after this update, old default text "MYPRINTING / MYPRINTING.IN / myprinting.in" in Website & brand, Contact, pages and the Brands list is changed once. Email sending settings (SMTP) are not touched.

## Payments (Admin → Sales → Payments)
- Every Razorpay payment for orders and Besnu cards is recorded: payment ID, Razorpay order ID, amount, method (UPI, card…), status, Razorpay fee and GST on the fee, failure reason.
- An order becomes "paid" only after the signature is checked (checkout) or a signed webhook arrives with the right amount in INR.
- Webhook events are remembered (x-razorpay-event-id), so the same event sent again does nothing.
- Problems are flagged and shown in the bell: paid twice, wrong amount, payment with no order. Mark "Checked", or "Refund" the extra payment.
- Failed payments keep the reason (from the webhook and from the customer's checkout window).
- Refunds: from the order page (reason required, saved in the Activity log); refund.processed / refund.failed webhooks update the status.
- "Check with Razorpay": pick a day, compare Razorpay's payments with ours, and see the settlements sent to the bank (amount, fees, GST, UTR).
- Gateway box shows Test / Live mode from the key, masked key, secret and webhook status, last webhook time.
- Razorpay webhook: URL https://your-site/api/pay/webhook, events payment.captured, payment.failed, order.paid, refund.processed, refund.failed; save the webhook secret in Settings › Payment methods.
- Branch managers cannot open Payments.

## Contact us page
A "Contact us" page (phone, email, address, hours, business details) is added to the footer. Fill in the [ ] parts in Admin → Content → Pages.

## Package folders (MYPRINTINGO zip)
When these folders sit next to the website folder, the server uses them:
- ../02-product-photos  → served as /img/p (replace a photo with the same name and it is live)
- ../03-price-excel     → put prices.xlsx here; prices go live within a minute (RESULT.txt, done/)
- ../05-server-data     → database, customer photos, Besnu photos, admin-uploaded pictures (site-uploads)
Without them the server uses data/, public/img/p and price-update/ inside this folder.
settings.env (KEY=value) next to server.js is read at start (ADMIN_PASSWORD, PORT, RAZORPAY_*).

## Staff management (Admin › Team)
- **Staff**: each staff member has their own sign-in plus a profile (department, designation, reporting manager, joining date, salary, address). *Switch off now* signs them out at once and returns their open work to the department.
- **Roles**: ready-made Order Manager, Photo Editor, Printing Operator, Production Manager, Customer Support, Dispatch Manager and Accountant, plus your own roles. Actions: View, Create, Edit, Delete, Approve, Assign, Export, Special, Restricted (only orders given to that person). *Customer photos* and *Money* are separate permissions, checked on the server.
- **Work**: confirmed orders are given out automatically by product category (Assignment rules) to the least busy person of the department: Photo editing → Printing (or Outsourcing) → Packing. Printing needs a quality check; a rejected print makes a reprint task. Every step is in the order's activity history.
- **Department boards, Vendors, Attendance, Leave, Salaries, Team reports** are under Team. Tests: `tests/staff_test.js`, `tests/staff_ui_test.py`.

## Sign in with Google (customers)
- Off until switched on in Admin → Settings → **Customer sign in**: tick "Show Continue with Google" and paste the **Google Client ID**. No client secret is used or stored.
- Get the Client ID: Google Cloud Console → APIs & Services → OAuth consent screen (External, app name MYPRINTINGO, support email, privacy policy link https://myprintingo.com/privacy) → Credentials → Create credentials → OAuth client ID → Web application. Authorised JavaScript origins: `https://myprintingo.com` and `https://www.myprintingo.com`.
- How it works: Google's own button gives the browser a signed ID token; the server (`google.js`) checks the signature with Google's public keys, the client ID, the issuer, the expiry and that the email is verified.
- First time: the customer adds a mobile number (for delivery and SMS). A new number is checked with an SMS code when SMS is set up. A number that already has an account is joined only after that account's password or an SMS code, never by email alone. After that, Google signs them in with one tap. Accounts made with Google have no usable password until the customer sets one with "Forgot password?".
- Tests: `tests/google_test.js` (32 checks, fake Google keys on port 3933: start the server with `GOOGLE_CERTS_URL=http://127.0.0.1:3933/certs`), `tests/google_ui_test.py` (14 checks).

## Sign-in codes on WhatsApp

Customers can sign in, create an account, reset a password and confirm their mobile with a 6 digit code sent on WhatsApp instead of SMS. WhatsApp codes need no DLT.

Set it up in **Admin › Settings › Notifications**:
- **Fast2SMS API key**: the same key is used for SMS and WhatsApp.
- **Send sign-in codes by**: SMS, WhatsApp, or WhatsApp then SMS if WhatsApp fails (the SMS fallback needs DLT).
- **WhatsApp phone number ID** and **WhatsApp template ID**: from Fast2SMS › WhatsApp, after your authentication template is approved.
- **Template values**: `{code}` is the code. If the template also has a copy-code button, use `{code}|{code}`.

Test: `FAST2SMS_URL=http://127.0.0.1:3944` (no OTP_DEV), then `node tests/whatsapp_otp_test.js`.

## Customer sign in: Google or mobile code (no passwords)

When sign-in codes can be sent (Fast2SMS key saved), the website has no password screens:
1. **Continue with Google**, or **Continue with WhatsApp** (shows "mobile number" when codes go by SMS).
2. Mobile number only → Send code.
3. Code only → Verify and sign in. A new number is asked its name once, then the account is made.

Existing customers who made a password before sign in with a code on the same mobile number; their orders stay. Google joining an existing number also uses a code.
If codes cannot be sent (no Fast2SMS key) but Google sign in is on, customers see only **Continue with Google**. Only when neither codes nor Google are set up do the old password screens come back, so the shop is never fully locked.

## Website design (2026)

Navy #13294B + orange #F28C28, floating glass header, deep navy hero with a search box and a moving wall of real product photos, bento categories, How it works, Why choose us, Google reviews / Instagram / WhatsApp offers cards.
- **Phones:** bottom tab bar (Home, Categories, Search, Cart, Account) and a price + Add to cart bar on product pages.
- **Photos:** drag and drop on the product picture, and **Crop / rotate** for each added photo (print-size shape, original, square, 4:3; rotate; zoom; drag). The edited photo replaces the original in the order and the "may print blurry" check updates live.
- **Recently viewed:** kept only in the customer's browser, with a Clear button.
- **Google reviews link:** Admin › Settings › Website and brand › Social media links. The reviews and Instagram cards show only when a link is saved.
- All styles are in `<style id="premium">`, the extra behaviour in `#premium-js` and `#future-js` at the end of `public/index.html`. Motion turns off when the phone asks for reduced motion.

## Legal details shown (India)

Filled from **Admin › Settings › Website and brand** (legal name, owner, GSTIN, grievance officer name, email and phone) and **Contact information** (address, phone, email). Not legal advice: have a lawyer check the policy pages.
- **Website footer** (Consumer Protection (E-Commerce) Rules, 2020): seller legal name and proprietor, address, GSTIN if any, customer care, grievance officer with the 48 hours / one month promise, country of origin India, National Consumer Helpline 1915 / 1800-11-4000 / WhatsApp 8800001915.
- **Product page:** "Sold and printed by … · Country of origin: India".
- **Sign in** (DPDP Act 2023 / DPDP Rules 2025): an itemised notice of what is collected and why, in English, Gujarati and Hindi, with the Privacy Policy link, rights and the grievance contact.
- **Account › Privacy and my data:** download my data (JSON) and delete my account (`GET /api/me/data`, `POST /api/me/delete` with `{confirm:'DELETE'}`). Delete is refused while an order is open or a business bill is unpaid; bills of past orders are kept for tax records.
- **Rider app:** joining and Profile show what rider data is collected and why, masked Aadhaar advice, independent partner / e-Shram note, safety lines, grievance contact and a "Stop working and delete my data" WhatsApp button. When an application is rejected, the licence and ID proof files are deleted at once.

## Data protection safeguards (DPDP Act 2023, Rules 2025: in force from 13 May 2027)

- **Adults only (Section 9 / Rule 10):** a new customer account (code, Google or password) needs "I am 18 years or older" ticked; the server refuses without it (`adult` field) and saves when it was confirmed (`users.adult`). Under 18s are told to ask a parent or guardian to sign in and order. Riders must also confirm 18+.
- **No trackers:** the website loads no advertising or analytics trackers. Do not add any (Google Analytics, Meta Pixel and so on) without a cookie consent banner, and never for children.
- **Secrets stay on the server:** Razorpay Key Secret, webhook secret, Fast2SMS key, Gmail app password and VAPID keys live only in `settings.env` / the server database; `conf.js` and the website never carry them, and admin shows saved secrets as dots. `settings.env`, `.env` and `data/` are in `.gitignore`. Checked: no secret in the code or git history.
- **Security headers:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and HSTS on HTTPS.

### If customer data leaks (Rule 7: 72 hours)
1. **At once:** stop the leak (change the admin password, the Razorpay and Fast2SMS keys, and `SESSION_SECRET`; restart the server so everyone is signed out).
2. **Without delay:** tell the Data Protection Board of India and every affected customer in plain words: what happened, what data, what they should do, and who to contact (Grievance Officer).
3. **Within 72 hours:** send the Board a full report: what happened, when, how many people, what was done, and the steps taken so it does not happen again.
4. Keep the Admin › Activity log and server logs; do not delete anything.

## Birthday wishes (WhatsApp) and orders for children

**Sign up asks for the date of birth** (website, Google sign up and rider app). The age is counted by itself.
Under 18 cannot make an account: the page asks a parent or guardian to sign in and order for the child.
An optional tick, "Send me birthday wishes and offers on WhatsApp", is the customer's consent (DPDP Act 2023).
Existing customers can add their birthday and switch wishes on or off in Account › Privacy and my data.

**Admin › Marketing › Birthday wishes**
- Switch on, choose the send time (Indian time), discount %, days valid, minimum order and most discount.
- Add the ID of a **Marketing** WhatsApp template approved in Fast2SMS, and its values, e.g. `{name}|{pct}|{code}|{days}`.
- Every day from that hour, each customer who agreed and has a birthday today gets one wish with a personal
  one-time coupon (`BDAY-NAME123`). The coupon works only on that customer's own account. One wish per year.
  People born on 29 Feb are wished on 28 Feb in other years. A failed message is tried again (3 times a day).
- Riders who agreed in the rider app get a greeting (their own template, no coupon).
- "Send a test" and "Send now" buttons; the last 30 messages are listed with the reason when one fails.
- Wishes go **only** to people who ticked the box. Nobody under 18 has an account, so children never get offers.

**For my child** (passport, exam and visa photos): the parent picks "For my child (under 18)" and types only
the child's name, class and school, and ticks the parent consent. No child mobile, date of birth or Aadhaar.
The details and consent are saved on the order (shown in the item text in admin).

## GST per product (GST 2.0)

Each product has its own GST rate (Admin › Products › edit › GST rate). Empty = the shop rate in Settings › Tax.
Set once on 28 Dec 2026 from the GST 2.0 rate schedule (Notification 9/2025-CT(Rate), from 22 Sep 2025); the CA should confirm:
- 5%: ceramic mugs (6912), wooden tea mug (4419), steel and aluminium bottles (7323/7615), wooden photo frames (4414),
  wooden gifts and keychains (4420), geometry/compass box, chocolate wrapper (1806).
- 5% up to ₹2,500 a piece, 18% above: t-shirts, caps, bedsheet, curtain, canopy (clothes and made-up textiles).
- 18%: photos and printed matter (4911), calendars (4910), acrylic and plastic items (3926/3924), cushions and pillows (9404),
  clocks, tiles, glass, wallet, mouse pad, pen drive, pens, badges, standee.
A cart with different rates is taxed line by line (discounts shared by value). Each order keeps `taxes: [{rate, taxable, tax}]`
and the bill shows CGST + SGST (or IGST) for each rate. Older orders print as before.

## Photo albums

New category **Photo Albums** with four products (sample prices, change them in Admin › Products): Wedding album, Photobook, Baby album and Mini album. The category and products are added once on start (`seed_albums`), after Frames, unless they already exist.

- **How the price works:** each price option is a size (quantity 1, label like `12×36 in`). Its price includes the first sheets ("Sheets in the size price", 1 sheet = 2 pages). Extra sheets cost the "Price of one extra sheet" (one number, or one per size). Cover, paper and gift box add their extra price. "I send ready pages" takes off a fixed amount. All of this is in catalog.js (`alPrice`), so the website and the server always agree.
- **Admin › Products › (album) › Photo album options:** sheets, steps, extra sheet price, covers and papers (one per line: `Leather = 700`), gift box price (0 = not offered) and the ready-pages discount.
- **Customer:** chooses size, sheets, cover, paper, gift box and who designs. Adds up to 60 photos, or pastes a Google Drive / Google Photos link (only those two hosts are taken). Names on the cover and the event date go into the order note.
- **Photos of album orders are kept 30 days** (other orders: the "Keep photos" setting, 7 days by default), because design and approval take time. The privacy policy says so.
- **Design approval online:** open the album order in Admin › Orders. In "Album design to customer (WhatsApp)" upload the design: up to 40 page pictures (JPG, PNG, WEBP, 15 MB each) or one PDF up to 40 MB. WhatsApp opens with the customer's number and a private link. On that page the customer sees the pages (or opens the PDF), taps **Approve, print it** or **Ask for changes** with the page number. 2 rounds of changes are free; after that the page asks them to WhatsApp the shop (more changes may cost extra). Answers show on the order page and the admin bell.
- **Admin › Sales › Album orders:** a board of every album order (last 180 days) in 5 columns: To design → Waiting for customer → Changes asked → Approved: print → Ready / delivered. Cards move by themselves from the customer's answers and the order status. It also shows how much space album photos take on the server.
- Album pictures in `public/img/p/album-*.jpg` are original drawings made for this site. Replace them with photos of your own albums when you can.
- GST: HSN 4911 at 18% (same as photo prints). Please confirm with your CA.
- Test: `tests/album_test.js` (53 checks).

## Shraddhanjali category

Shraddhanjali photos have their own category (after Passport & Photos). It is moved once on start (`seed_shr_cat`): the category is made, the product moves, the Passport category text drops the word Shraddhanjali, and the staff rule for Passport & Photos is copied so these orders still start with photo editing. The category page also links to the online Besnu / Shraddhanjali card maker.
