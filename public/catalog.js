/* MYPRINTINGO catalog: products, prices, delivery and ETA rules.
   Used by the website AND the server, so prices are checked on the server too.
   Change prices here only. */
(function (root) {
let PR={'4x6':[20,150,20],'5x7':[30,200,30],'6x8':[40,250,40],'8x12':[80,350,60],'10x12':[120,450,80],'10x14':[150,500,90],'12x15':[180,600,100],'12x18':[220,700,120],'16x20':[350,1000,180],'20x24':[500,1400,250],'20x30':[650,1800,300],'24x36':[900,2400,400],'30x40':[1300,3200,550]};
let FIN=['Only print','With glass frame','Print + lamination'];
let P=[
 {id:'pp',n:'Passport & stamp size photos',cat:'Passport & Photos',d:'Urgent delivery near our studio. Passport size, or passport with stamp size photos, for PAN, Aadhaar, forms and admissions.',ic:'passport',bg:'#d6f1fb',tag:'Urgent delivery',q:[[8,50],[16,70],[32,100],[10,50,'6 passport + 4 stamp']],u:'photos'},
 {id:'exam',n:'NEET / JEE exam photos',cat:'Passport & Photos',d:'Passport and postcard photos with your name and photo date printed, as asked for NEET, JEE Main and CUET. Upload one photo, get both sizes.',ic:'passport',bg:'#e3ecff',tag:'Exam ready',q:[[8,50,'8 passport photos'],[2,50,'2 postcard photos (4×6)'],[10,100,'Combo: 8 passport + 2 postcard']],u:'sets',about:['One photo upload makes both: passport size (35×45 mm) and postcard size (4×6 inch)','Your name and the photo date are printed under the photo, as exams ask','White background, face and shoulders, both ears visible: see the checklist before you upload','Urgent delivery near our studio, so you are ready on exam day']},
 {id:'visa',n:'Visa photos',cat:'Passport & Photos',d:'Visa size photos as per embassy rules (US, UK, Canada, Schengen and more).',ic:'visa',bg:'#ffd6ec',q:[[8,80],[16,130],[32,200]],u:'photos'},
 /* SAMPLE PRICES: set your own */
 {id:'shr',n:'Shraddhanjali photo',cat:'Shraddhanjali',d:'Memorial photo with name and dates, printed and framed. Urgent delivery near our studio.',ic:'frame',bg:'#f3efe6',tag:'Urgent delivery',q:[[1,299,'A4 print only'],[1,449,'A4 with frame'],[1,749,'12×18 with frame'],[1,1199,'18×24 with frame']],u:'photos'},
 {id:'prt',n:'Photo printing, all sizes',cat:'Passport & Photos',d:'Every size from 4×6 to 30×40. Only print, with glass frame or with lamination.',ic:'photo',bg:'#fff3b0',tag:'4×6 to 30×40',q:Object.keys(PR).map(s=>[s,PR[s][0]]),u:'print',fin:true},
 /* PHOTO ALBUMS, SAMPLE PRICES: set your own. Each price option is a size; the price includes the first al.min sheets (1 sheet = 2 pages) */
 {id:'album-wedding',n:'Wedding album',cat:'Photo Albums',d:'Large lay-flat wedding album. Send us your photos, our designers make the pages, you see the full design and approve it before we print.',ic:'photo',bg:'#fbe3d2',tag:'Most loved',q:[[1,4999,'12×30 in'],[1,5599,'12×36 in'],[1,4499,'12×24 in']],u:'pcs',days:10,alb:true,al:{min:20,max:60,step:5,per:[180,200,160],covers:[['Photo hardcover',0],['Leather with name in gold',700],['Acrylic glass cover',1200]],papers:[['Glossy',0],['Matte',0],['NT lay-flat (thick)',900]],box:800,own:300},images:['img/p/album-wedding-1.jpg','img/p/album-wedding-2.jpg']},
 {id:'album-book',n:'Photobook',cat:'Photo Albums',d:'Hard cover photobook with your photo on the cover. For birthdays, trips, college and family.',ic:'photo',bg:'#dfeaf8',tag:'Any event',q:[[1,999,'8×8 in'],[1,1299,'8×12 in'],[1,1799,'12×12 in']],u:'pcs',days:7,alb:true,al:{min:10,max:40,step:5,per:[50,70,90],covers:[['Photo hardcover',0],['Leather',400]],papers:[['Glossy',0],['Matte',0],['NT lay-flat (thick)',400]],box:400,own:150},images:['img/p/album-book-1.jpg']},
 {id:'album-baby',n:'Baby album',cat:'Photo Albums',d:'Month by month pages for the first year, with soft colours and your baby’s name.',ic:'photo',bg:'#fde7ee',tag:'First year',q:[[1,1499,'8×12 in'],[1,1999,'12×12 in']],u:'pcs',days:7,alb:true,al:{min:12,max:30,step:2,per:[70,90],covers:[['Photo hardcover',0],['Leather with name',400]],papers:[['Glossy',0],['Matte',0],['NT lay-flat (thick)',500]],box:500,own:150},images:['img/p/album-baby-1.jpg']},
 {id:'album-mini',n:'Mini album',cat:'Photo Albums',d:'Small album, a copy of the big one for parents and friends.',ic:'photo',bg:'#e6f3e2',tag:'Gift',q:[[1,499,'6×6 in'],[1,649,'6×8 in']],u:'pcs',days:7,alb:true,al:{min:10,max:30,step:5,per:[30,40],covers:[['Soft photo cover',0],['Hard photo cover',150]],papers:[['Glossy',0],['Matte',0]],box:0,own:100},images:['img/p/album-mini-1.jpg']},
 {id:'ts',n:'Custom t-shirt',cat:'Apparel',d:'Cotton round neck, front print, sizes S to XXL.',ic:'tee',bg:'#ffd6ec',tag:'New',q:[[1,399],[5,1849],[10,3499],[25,7999]],u:'pcs',images:["img/p/ts-1.jpg", "img/p/ts-2.jpg"]},
 {id:'cap',n:'Printed cap',cat:'Apparel',d:'Adjustable cotton cap with front logo.',ic:'cap',bg:'#fff3b0',q:[[1,249],[10,2199],[25,4999]],u:'pcs'},
 {id:'mug',n:'Photo mug',cat:'Mugs & Bottles',d:'11 oz ceramic mug, wrap-around print, dishwasher safe.',ic:'mug',bg:'#d6f1fb',tag:'Gift',q:[[1,299],[2,549],[6,1499],[12,2799]],u:'mugs',images:["img/p/mug-1.jpg"]},
 {id:'frame',n:'Photo frame print',cat:'Frames',d:'A4 photo print in a black wooden frame, for your table or wall.',ic:'frame',bg:'#ffd6ec',q:[[1,449],[2,849],[5,1999]],u:'frames',images:["img/frame-desk.jpg", "img/frame-wall.jpg", "img/frame-set.jpg"]},
 /* SAMPLE PRICES for the two new frames: set your own */
 {id:'acrylic',n:'Acrylic glass frame',cat:'Frames',d:'Your photo printed behind clear glossy acrylic, with wall mounting studs.',ic:'frame',bg:'#e7e8ec',tag:'New',q:[[1,799,'8×12 in'],[1,1299,'12×18 in'],[1,2199,'16×24 in'],[1,3999,'24×36 in']],u:'frames',images:["img/acrylic.jpg"]},
 {id:'cframe',n:'Customised frame',cat:'Frames',d:'A framed print designed with your photos and details: baby birth details, birthday, anniversary, heart photo collage or photo collage.',ic:'frame',bg:'#d6f1fb',tag:'Customize',q:[[1,549,'A4 (8×12 in)'],[1,899,'12×18 in']],u:'frames'},
 {id:'flex',n:'Flex banner',cat:'Signage',d:'Flex banners in any size, priced by the square foot. Type your size in feet, choose the material, and add eyelets if you need them.',ic:'banner',bg:'#e7e8ec',q:[[1,15,'Flex banner'],[1,25,'Star flex'],[1,35,'Vinyl']],u:'banners',sqft:true,sq:{min:100,eyelet:20,design:100,maxW:10,maxH:50},images:['img/p/flex-1.jpg','img/p/flex-2.jpg']},
 {id:'standee',n:'Roll-up standee',cat:'Signage',d:'6×3 ft with an aluminium stand and carry bag.',ic:'standee',bg:'#d6f1fb',q:[[1,1899],[2,3599],[5,8499]],u:'pcs',images:["img/p/standee-1.jpg"]},
 /* Products from the Plezer Digital catalogue. ESTIMATED PRICES: check and set your own in the admin panel */
 {"id":"mug-colour","n":"Inside colour mug","cat":"Mugs & Bottles","d":"Ceramic mug with a coloured inside and handle. Your photo is printed all around. Print area 7.5×3.5 in.","ic":"mug","bg":"#dff1fb","q":[[1,279],[2,529],[6,1499]],"u":"mugs","days":2,"images":["img/p/mug-colour-1.jpg"]},
 {"id":"mug-black","n":"Black photo mug","cat":"Mugs & Bottles","d":"Glossy black ceramic mug with a white photo panel. Print area 7.6×3.4 in.","ic":"mug","bg":"#dff1fb","q":[[1,299],[2,569],[6,1599]],"u":"mugs","days":2,"images":["img/p/mug-black-1.jpg"]},
 {"id":"mug-silver","n":"Silver shine mug","cat":"Mugs & Bottles","d":"Metallic silver mug that shines around your photo. Print area 7.5×3.5 in.","ic":"mug","bg":"#dff1fb","q":[[1,399],[2,759]],"u":"mugs","days":2,"images":["img/p/mug-silver-1.jpg"]},
 {"id":"mug-golden","n":"Golden shine mug","cat":"Mugs & Bottles","d":"Metallic gold mug, a rich gift for weddings and anniversaries. Print area 7.5×3.5 in.","ic":"mug","bg":"#dff1fb","q":[[1,399],[2,759]],"u":"mugs","days":2,"images":["img/p/mug-golden-1.jpg"]},
 {"id":"mug-magic","n":"Magic mug","cat":"Mugs & Bottles","d":"Looks plain black when cold. Pour a hot drink and your photo appears. Print area 7.5×3.5 in.","ic":"mug","bg":"#dff1fb","q":[[1,349],[2,669],[6,1899]],"u":"mugs","tag":"Magic","days":2,"images":["img/p/mug-magic-1.jpg"]},
 {"id":"mug-plastic","n":"Kids plastic mug","cat":"Mugs & Bottles","d":"Unbreakable plastic mug for children, all-round photo print. Print area about 7.5×3.5 in.","ic":"mug","bg":"#dff1fb","q":[[1,199,"White"],[1,229,"Inside colour"]],"u":"mugs","days":2,"images":["img/p/mug-plastic-1.jpg","img/p/mug-plastic-2.jpg"],"oimg":[0,1]},
 {"id":"mug-heart","n":"Heart handle mug","cat":"Mugs & Bottles","d":"Ceramic mug with a heart-shaped handle, a lovely couple gift. Print area 7.5×3.5 in.","ic":"mug","bg":"#dff1fb","q":[[1,349,"White handle"],[1,379,"Blue handle"],[1,379,"Red handle"]],"u":"mugs","days":2,"images":["img/p/mug-heart-1.jpg","img/p/mug-heart-2.jpg","img/p/mug-heart-3.jpg"],"oimg":[0,1,2]},
 {"id":"mug-couple","n":"Couple mug set","cat":"Mugs & Bottles","d":"Two white mugs that make one picture together, like Mr and Mrs. Print area 7.5×3.5 in each.","ic":"mug","bg":"#dff1fb","q":[[1,599]],"u":"sets","tag":"Gift","days":2,"images":["img/p/mug-couple-1.jpg"]},
 {"id":"mug-tea","n":"Small tea mug","cat":"Mugs & Bottles","d":"Small ceramic tea cup with your photo or logo. Print area 6.5×2.5 in.","ic":"mug","bg":"#dff1fb","q":[[1,179],[6,999]],"u":"mugs","days":2,"images":["img/p/mug-tea-1.jpg"]},
 {"id":"mug-wood","n":"Wooden tea mug","cat":"Mugs & Bottles","d":"Natural wooden mug with your name engraved. Name only, no photo.","ic":"mug","bg":"#efe7dc","q":[[1,399,"Small"],[1,499,"Big"]],"u":"mugs","days":2,"images":["img/p/mug-wood-1.jpg","img/p/mug-wood-2.jpg"],"oimg":[0,1]},
 {"id":"bottle-sipper","n":"Photo sipper bottle","cat":"Mugs & Bottles","d":"Aluminium sipper bottle with a clip, your photo printed all around. Print area 9.4×4.4 in.","ic":"bottle","bg":"#dff1fb","q":[[1,349],[2,669]],"u":"pcs","days":2,"images":["img/p/bottle-sipper-1.jpg"]},
 {"id":"bottle-sport","n":"Photo sport bottle","cat":"Mugs & Bottles","d":"Aluminium sport bottle with a flip straw lid. Print area 9.4×4.4 in.","ic":"bottle","bg":"#dff1fb","q":[[1,399],[2,769]],"u":"pcs","days":2,"images":["img/p/bottle-sport-1.jpg"]},
 {"id":"bottle-smart","n":"Smart LED name bottle","cat":"Mugs & Bottles","d":"Steel vacuum bottle that shows the drink temperature on the lid, with your name printed. Name only.","ic":"bottle","bg":"#eceff3","q":[[1,599]],"u":"pcs","tag":"New","days":4,"images":["img/p/bottle-smart-1.jpg"]},
 {"id":"pillow-rose-heart","n":"Rose fur heart pillow","cat":"Pillows & Bedsheets","d":"Heart-shaped pillow with a soft rose fur border and your photo in the middle.","ic":"heart","bg":"#ffe0ea","q":[[1,449,"Red"],[1,449,"Pink"]],"u":"pcs","days":2,"images":["img/p/pillow-rose-heart-1.jpg","img/p/pillow-rose-heart-2.jpg"],"oimg":[0,1]},
 {"id":"pillow-rose-sq","n":"Rose fur square pillow","cat":"Pillows & Bedsheets","d":"Square pillow with a soft rose fur border. Photo print 8×8 in.","ic":"pillow","bg":"#ffe0ea","q":[[1,399,"Red"],[1,399,"Pink"]],"u":"pcs","days":2,"images":["img/p/pillow-rose-sq-1.jpg","img/p/pillow-rose-sq-2.jpg"],"oimg":[0,1]},
 {"id":"pillow-fur-heart","n":"Long fur heart pillow","cat":"Pillows & Bedsheets","d":"Heart-shaped pillow with a fluffy long fur border and your photo in the middle.","ic":"heart","bg":"#ffe0ea","q":[[1,449,"Red"],[1,449,"Pink"]],"u":"pcs","days":2,"images":["img/p/pillow-fur-heart-1.jpg","img/p/pillow-fur-heart-2.jpg"],"oimg":[0,1]},
 {"id":"pillow-fur-sq","n":"Long fur square pillow","cat":"Pillows & Bedsheets","d":"Square pillow with a fluffy long fur border. Photo print 8×8 in.","ic":"pillow","bg":"#ffe0ea","q":[[1,399,"Red"],[1,399,"Pink"]],"u":"pcs","days":2,"images":["img/p/pillow-fur-sq-1.jpg","img/p/pillow-fur-sq-2.jpg"],"oimg":[0,1]},
 {"id":"pillow-print","n":"Printed square pillow","cat":"Pillows & Bedsheets","d":"Fully printed pillow cover with your 8×8 in photo in a design you choose.","ic":"pillow","bg":"#ffe0ea","q":[[1,299,"Love print"],[1,299,"Red hearts"],[1,299,"Black stripes"],[1,299,"Smiley"],[1,299,"Navy dots"],[1,299,"Yellow balloons"]],"u":"pcs","days":2,"images":["img/p/pillow-print-1.jpg","img/p/pillow-print-2.jpg","img/p/pillow-print-3.jpg","img/p/pillow-print-4.jpg","img/p/pillow-print-5.jpg","img/p/pillow-print-6.jpg"],"oimg":[0,1,2,3,4,5]},
 {"id":"magic-pillow","n":"Magic sequin pillow","cat":"Pillows & Bedsheets","d":"Sequin pillow cover: brush one way to show your photo, brush back to hide it.","ic":"pillow","bg":"#ffe0ea","q":[[1,599]],"u":"pcs","tag":"Magic","days":3},
 {"id":"curtain","n":"Photo printed curtain","cat":"Pillows & Bedsheets","d":"Curtain printed with your photo or design. Tell us your window or door size in the notes.","ic":"curtain","bg":"#ffe0ea","q":[[1,1499,"4×7 ft"],[1,1999,"5×7 ft"]],"u":"pcs","days":5},
 {"id":"pillow-big","n":"Big photo pillow, both sides","cat":"Pillows & Bedsheets","d":"Large pillow printed edge to edge on both sides. Make a collage of many photos.","ic":"pillow","bg":"#ffe0ea","q":[[1,499,"18×18 in"],[1,599,"16×24 in"],[1,699,"17×27 in"]],"u":"pcs","days":2,"images":["img/p/pillow-big-1.jpg","img/p/pillow-big-2.jpg","img/p/pillow-big-3.jpg"],"oimg":[0,1,2]},
 {"id":"bedsheet","n":"Photo bedsheet with 2 pillow covers","cat":"Pillows & Bedsheets","d":"Double bedsheet 90×110 in and two pillow covers 17×27 in, printed all over with your photo and design.","ic":"bedsheet","bg":"#ffe0ea","q":[[1,2499]],"u":"sets","tag":"New","about":["Bedsheet 90×110 in, pillow covers 17×27 in","Main photo area up to 54×74 in, with a design border"],"days":4,"images":["img/p/bedsheet-1.jpg","img/p/bedsheet-2.jpg","img/p/bedsheet-3.jpg"]},
 {"id":"tile-print","n":"Photo on tile","cat":"Frames","d":"Your photo or a devotional picture printed on a glossy ceramic tile, with a stand.","ic":"tile","bg":"#efe7dc","q":[[1,499,"8×12 in"],[1,899,"12×18 in"]],"u":"pcs","days":2,"images":["img/p/tile-print-1.jpg","img/p/tile-print-2.jpg","img/p/tile-print-3.jpg"]},
 {"id":"glass-print","n":"Photo on glass","cat":"Frames","d":"Your photo printed on clear glass for a bright, glossy look.","ic":"tile","bg":"#efe7dc","q":[[1,699,"8×12 in"],[1,1199,"12×18 in"]],"u":"pcs","days":2,"images":["img/p/glass-print-1.jpg","img/p/glass-print-2.jpg","img/p/glass-print-3.jpg"]},
 {"id":"ac-year","n":"One year baby photo frame","cat":"Acrylic & Wooden Gifts","d":"Frosted acrylic frame with 12 month-by-month photos and your baby’s name. Size 12×12 in.","ic":"plaque","bg":"#eef0ff","q":[[1,1299]],"u":"frames","tag":"Baby","days":4,"images":["img/p/ac-year-1.jpg"]},
 {"id":"ac-family","n":"Family collage acrylic frame","cat":"Acrylic & Wooden Gifts","d":"Frosted acrylic frame with one big and three small photos and the word Family. Size 9×12 in.","ic":"plaque","bg":"#eef0ff","q":[[1,899]],"u":"frames","days":4,"images":["img/p/ac-family-1.jpg"]},
 {"id":"ac-couple","n":"Couple acrylic frame with names","cat":"Acrylic & Wooden Gifts","d":"Clear acrylic with a gold mirror border, your photo and both names. Size 8×12 in.","ic":"plaque","bg":"#eef0ff","q":[[1,799]],"u":"frames","days":4,"images":["img/p/ac-couple-1.jpg"]},
 {"id":"ac-heart","n":"Heart acrylic frame with date","cat":"Acrylic & Wooden Gifts","d":"Clear heart-shaped acrylic with three heart photos, names and your special date. Size 7.5×8 in.","ic":"heart","bg":"#eef0ff","q":[[1,699]],"u":"frames","days":4,"images":["img/p/ac-heart-1.jpg"]},
 {"id":"ac-wedding","n":"Wedding arch acrylic frame","cat":"Acrylic & Wooden Gifts","d":"Arch-shaped clear acrylic with a round photo and your wedding names. Size 8×11 in.","ic":"plaque","bg":"#eef0ff","q":[[1,799]],"u":"frames","days":4,"images":["img/p/ac-wedding-1.jpg"]},
 {"id":"ac-sibling","n":"Best sister or brother frame","cat":"Acrylic & Wooden Gifts","d":"Round photo frame with big SIS or BRO letters and a message. Size 9×11 in.","ic":"plaque","bg":"#eef0ff","q":[[1,749,"Sister"],[1,749,"Brother"]],"u":"frames","days":4,"images":["img/p/ac-sibling-1.jpg"],"oimg":[0,null]},
 {"id":"ac-cutout","n":"Acrylic cut-out photo stand","cat":"Acrylic & Wooden Gifts","d":"Your photo cut to shape around the people, on a stand with your names.","ic":"cutout","bg":"#eef0ff","q":[[1,799,"8×12 in"],[1,899,"9×12 in with signboard"]],"u":"pcs","days":4,"images":["img/p/ac-cutout-1.jpg","img/p/ac-cutout-2.jpg","img/p/ac-cutout-3.jpg","img/p/ac-cutout-4.jpg","img/p/ac-cutout-5.jpg"]},
 {"id":"ac-baby","n":"Baby birth details frame","cat":"Acrylic & Wooden Gifts","d":"Baby foot-shaped frame with birth date, time, weight and length, plus a round photo. Size 10×10 in.","ic":"plaque","bg":"#eef0ff","q":[[1,899]],"u":"frames","tag":"Baby","days":4,"images":["img/p/ac-baby-1.jpg"]},
 {"id":"ac-heartphoto","n":"Heart photo acrylic stand","cat":"Acrylic & Wooden Gifts","d":"Big heart-shaped photo on clear acrylic with your names in gold. Size 9×11 in.","ic":"heart","bg":"#eef0ff","q":[[1,799]],"u":"pcs","days":4,"images":["img/p/ac-heartphoto-1.jpg"]},
 {"id":"ac-record","n":"Music record photo plaque","cat":"Acrylic & Wooden Gifts","d":"Round record-style plaque with your photo, names and your favourite song title. Size 10×10 in.","ic":"plaque","bg":"#eef0ff","q":[[1,999]],"u":"pcs","tag":"New","days":4,"images":["img/p/ac-record-1.jpg"]},
 {"id":"ac-stand","n":"Acrylic photo stand with wooden base","cat":"Acrylic & Wooden Gifts","d":"Your photo on acrylic, standing in a wooden base with your names engraved.","ic":"plaque","bg":"#eef0ff","q":[[1,499,"4×12 in"],[1,649,"6×12 in"]],"u":"pcs","days":4,"images":["img/p/ac-stand-1.jpg","img/p/ac-stand-2.jpg","img/p/ac-stand-3.jpg"],"oimg":[0,1]},
 {"id":"wood-log","n":"Wooden log photo engraving","cat":"Acrylic & Wooden Gifts","d":"Your photo and names engraved on a natural wood slice with bark. About 7.5×7.5 in.","ic":"carving","bg":"#efe7dc","q":[[1,899]],"u":"pcs","days":4,"images":["img/p/wood-log-1.jpg"]},
 {"id":"wood-carving","n":"Wooden carving photo","cat":"Acrylic & Wooden Gifts","d":"Your photo and message laser-engraved on a wooden board.","ic":"carving","bg":"#efe7dc","q":[[1,699,"6×8 in"],[1,999,"8×12 in"],[1,1499,"12×15 in"],[1,1799,"12×18 in"]],"u":"pcs","days":4,"images":["img/p/wood-carving-1.jpg","img/p/wood-carving-2.jpg","img/p/wood-carving-3.jpg","img/p/wood-carving-4.jpg"],"oimg":[0,1,2,3]},
 {"id":"clock-glass","n":"Square photo wall clock","cat":"Clocks & Calendars","d":"Glass wall clock with your photo as the dial. Size 12×12 in.","ic":"clock","bg":"#e8f6ea","q":[[1,899]],"u":"pcs","days":4,"images":["img/p/clock-glass-1.jpg"]},
 {"id":"clock-multi","n":"Multi-photo frosted clock","cat":"Clocks & Calendars","d":"Round frosted acrylic clock with one big and four small photos. Size 12×12 in.","ic":"clock","bg":"#e8f6ea","q":[[1,1199]],"u":"pcs","days":4,"images":["img/p/clock-multi-1.jpg"]},
 {"id":"clock-family","n":"Family photo clock","cat":"Clocks & Calendars","d":"Black cut-out number clock with four photos and a family message. Size 12×12 in.","ic":"clock","bg":"#e8f6ea","q":[[1,1299]],"u":"pcs","tag":"New","days":4,"images":["img/p/clock-family-1.jpg"]},
 {"id":"cal-wall","n":"Wall photo calendar","cat":"Clocks & Calendars","d":"Big wall calendar with your photos, 12×18 in.","ic":"calendar","bg":"#e8f6ea","q":[[1,349],[5,1499]],"u":"pcs","days":2,"images":["img/p/cal-wall-1.jpg"]},
 {"id":"cal-desk","n":"Table photo calendar","cat":"Clocks & Calendars","d":"Stand-up table calendar with a photo on every month.","ic":"calendar","bg":"#e8f6ea","q":[[1,299,"6×8 in"],[1,399,"8×11 in"]],"u":"pcs","days":2,"images":["img/p/cal-desk-1.jpg"]},
 {"id":"cal-wood","n":"Wooden photo calendar","cat":"Clocks & Calendars","d":"Wooden table calendar with your photo. Size 6×8 in.","ic":"calendar","bg":"#efe7dc","q":[[1,449]],"u":"pcs","days":2,"images":["img/p/cal-wood-1.jpg"]},
 {"id":"tee-couple","n":"Couple t-shirts","cat":"Apparel","d":"Two matching t-shirts with your words or photo. White, black or red. Back side printing costs extra.","ic":"tee","bg":"#fff0d6","q":[[1,749]],"u":"sets","tag":"Gift","about":["Kids sizes 18 to 32 (print 8×10 in)","Adult sizes 34 to 44 (print 8×11 in)"],"days":2,"images":["img/p/tee-couple-1.jpg"]},
 {"id":"tee-polo","n":"Collar (polo) t-shirt","cat":"Apparel","d":"Collar t-shirt with your logo or name. 13 colours, sizes M to XXXL.","ic":"polo","bg":"#fff0d6","q":[[1,499],[5,2299],[10,4299]],"u":"pcs","about":["Colours: black, white, dark heather, sport grey, forest, gold, light blue, maroon, navy, orange, purple, red, royal blue"],"days":2,"images":["img/p/tee-polo-1.jpg"]},
 {"id":"compass","n":"Photo compass box","cat":"Kids & School","d":"Plastic school compass box with your child’s photo and name. Print area 7.2×2.6 in.","ic":"lunchbox","bg":"#e6f4ff","q":[[1,249]],"u":"pcs","days":2,"images":["img/p/compass-1.jpg"]},
 {"id":"lunchbox","n":"Photo lunch box","cat":"Kids & School","d":"Lunch box with small containers and your child’s photo on the lid. Print area 7.8×4.7 in.","ic":"lunchbox","bg":"#e6f4ff","q":[[1,349]],"u":"pcs","days":2,"images":["img/p/lunchbox-1.jpg","img/p/lunchbox-2.jpg"]},
 {"id":"pad","n":"Acrylic writing pad","cat":"Kids & School","d":"Exam writing pad (clipboard) with your child’s photo. Size 10×14 in.","ic":"plaque","bg":"#e6f4ff","q":[[1,299]],"u":"pcs","days":2,"images":["img/p/pad-1.jpg"]},
 {"id":"piggy-bank","n":"Photo piggy bank","cat":"Kids & School","d":"Ceramic piggy money bank with your child’s photo and name.","ic":"piggy","bg":"#e6f4ff","q":[[1,349]],"u":"pcs","tag":"Kids","days":3},
 {"id":"keychain-poly","n":"Polymer photo keychain","cat":"Gifts","d":"Glossy double-sided keychain with your photo on both sides. About 52×52 mm.","ic":"keychain","bg":"#fff6c7","q":[[1,149,"Heart"],[1,149,"Round"],[1,149,"Square"]],"u":"pcs","days":2,"images":["img/p/keychain-poly-1.jpg","img/p/keychain-poly-2.jpg","img/p/keychain-poly-3.jpg"],"oimg":[0,1,2]},
 {"id":"keychain-wood","n":"Wooden photo keychain","cat":"Gifts","d":"Wooden keychain with your photo printed on it.","ic":"keychain","bg":"#fff6c7","q":[[1,129,"Square 51×51 mm"],[1,129,"Rectangle 62×42 mm"],[1,129,"Round 51 mm"]],"u":"pcs","days":2,"images":["img/p/keychain-wood-1.jpg","img/p/keychain-wood-2.jpg","img/p/keychain-wood-3.jpg"],"oimg":[0,1,2]},
 {"id":"keychain-engrave","n":"Engraved wooden keychain","cat":"Gifts","d":"Wooden keychain with your name or logo engraved. Good for shops and events.","ic":"keychain","bg":"#efe7dc","q":[[1,149],[10,1199]],"u":"pcs","days":2,"images":["img/p/keychain-engrave-1.jpg"]},
 {"id":"mobile-cover","n":"Photo mobile cover","cat":"Gifts","d":"Hard back cover with your photo or design. Tell us your phone model in the notes.","ic":"phone","bg":"#fff6c7","q":[[1,299]],"u":"pcs","days":2,"images":["img/p/mobile-cover-1.jpg","img/p/mobile-cover-2.jpg"]},
 {"id":"wallet","n":"Photo wallet","cat":"Gifts","d":"Black men’s wallet with your photo printed on the front.","ic":"wallet","bg":"#fff6c7","q":[[1,449]],"u":"pcs","days":4,"images":["img/p/wallet-1.jpg"]},
 {"id":"mousepad","n":"Photo mouse pad","cat":"Gifts","d":"Soft mouse pad with your photo. Print size 9.35×7.85 in.","ic":"mousepad","bg":"#fff6c7","q":[[1,199,"Rectangle"],[1,199,"Round"],[1,249,"Heart"]],"u":"pcs","days":2,"images":["img/p/mousepad-2.jpg","img/p/mousepad-1.jpg","img/p/mousepad-3.jpg"],"oimg":[0,1,2]},
 {"id":"pendrive","n":"Photo card pen drive","cat":"Gifts","d":"Credit card size pen drive with your photo, 85×55 mm. Ask us for the storage sizes we have.","ic":"badge","bg":"#fff6c7","q":[[1,499]],"u":"pcs","days":4,"images":["img/p/pendrive-1.jpg"]},
 {"id":"choco-wrap","n":"Personalised chocolate wrapper","cat":"Gifts","d":"Chocolate wrappers printed with your photo and message, made for Dairy Milk and Dairy Milk Silk bars. Good for birthdays and return gifts.","ic":"chocolate","bg":"#fff6c7","q":[[10,299,"Dairy Milk, 10 pcs"],[25,649,"Dairy Milk, 25 pcs"],[10,399,"Dairy Milk Silk, 10 pcs"],[25,899,"Dairy Milk Silk, 25 pcs"]],"u":"pcs","days":2,"images":["img/p/choco-wrap-1.jpg"]},
 {"id":"badge","n":"Name badge (brooch)","cat":"Office & Corporate","d":"Pin badge with your logo, name and designation, for staff and events.","ic":"badge","bg":"#eceff3","q":[[1,99],[10,799],[50,3499]],"u":"pcs","days":2,"images":["img/p/badge-1.jpg","img/p/badge-2.jpg","img/p/badge-3.jpg"]},
 {"id":"idcard","n":"PVC ID card","cat":"Office & Corporate","d":"Printed PVC identity card for schools and offices, 85×54 mm.","ic":"badge","bg":"#eceff3","q":[[1,79],[25,1499],[100,4999]],"u":"pcs","days":2,"images":["img/p/idcard-1.jpg"]},
 {"id":"pen-engrave","n":"Engraved name pen","cat":"Office & Corporate","d":"Pen with your name or company logo laser-engraved.","ic":"pen","bg":"#eceff3","q":[[1,199,"Wooden pen"],[1,349,"Metal pen"]],"u":"pcs","days":4,"images":["img/p/pen-engrave-1.jpg","img/p/pen-engrave-2.jpg","img/p/pen-engrave-3.jpg","img/p/pen-engrave-4.jpg"],"oimg":[0,1]},
 {"id":"nameplate","n":"Acrylic desk name plate","cat":"Office & Corporate","d":"Printed acrylic name plate for your office desk or counter.","ic":"banner","bg":"#eceff3","q":[[1,349,"10×2 in"],[1,499,"12×5 in"]],"u":"pcs","days":4,"images":["img/p/nameplate-1.jpg"]},
 {"id":"canopy","n":"Printed canopy tent","cat":"Signage","d":"Folding canopy tent printed with your shop name and logo, for events and exhibitions.","ic":"canopy","bg":"#e3ecff","q":[[1,6999,"4×4×7 ft"],[1,9999,"6×6×7 ft"]],"u":"pcs","days":6,"images":["img/p/canopy-1.jpg"]}
];

/* Delivery: flat charge, only inside Surendranagar (pincode 363xxx and within this distance of the city centre) */
let DELIVERY = 20, GST = 0.18;
/* Offers: applied automatically, best one wins. SAMPLE VALUES: set your own, or make the list empty [] for no offers. */
let OFFERS = [{ off: 25, min: 499 }, { off: 60, min: 999 }, { off: 150, min: 1999 }];
let ZONE = { name: 'Surendranagar', lat: 22.716, lng: 71.655, km: 9, pin: '363' };
/* delivery areas (set in Admin → Delivery areas): pins = pincodes or their first digits; on = we deliver there;
   fee = delivery charge for this area (null = normal charge); urgent = urgent delivery allowed; lat/lng/km = optional map circle */
let AREAS = [{ name: 'Surendranagar', pins: ['363'], on: true, fee: null, urgent: true, lat: 22.716, lng: 71.655, km: 9 }];
let HOURS = { open: 10, close: 20 };           // shop hours, 10 am to 8 pm
/* Studio location: SET THIS to your shop's exact map point (Google Maps: long-press the shop, copy the numbers). */
let STUDIO = { lat: 22.72228, lng: 71.64414, address: 'Shop No. 14 & 15, Brahmanand Chamber Vibhag 2, M.P. Shah Arts & Science College Road, Surendranagar 363002' };
/* Urgent delivery: only passport photos, only to a map-pinned address within 3 km of the studio, only in shop hours */
let URGENT = { km: 3, mins: 30, ids: ['pp', 'shr'] };
/* set by the admin panel (through /conf.js); these defaults are used when the site runs without the server */
let SITE = { phone: '+91 96874 24555', whatsapp: '919687424555', email: 'hello@myprintingo.com', hoursText: 'Mon to Sat, 10 am to 8 pm', areas: ['Surendranagar city', 'Ratanpar', 'Joravarnagar'], areaTitle: '', social: {}, open: true, closedMsg: '' };
let CONTENT = {};               // top bar, hero, marquee, slides, category tiles, pages list
/* delivery methods (Admin → Settings → Shipping and delivery). local = our staff, porter = Porter/Rapido, courier = courier company, pickup = studio */
let SHIP = { home: true, pickup: true, urgent: true, free: 0, localName: 'Home delivery', localNote: '', pickupName: 'Pick up from studio',
  porter: { on: true, name: 'Same-day express', fee: 80, free: 0, cod: false, note: 'Same day by a bike rider, booked after your order is printed.' },
  courier: { on: true, name: 'Courier', cover: 'india', feeGuj: 60, feeOther: 100, free: 999, dGuj: 4, dOther: 7, cod: false, note: 'Packed safely and sent with a trusted courier. Tracking number on your order page.', track: '' } };
let PAY = { online: true, cod: true, studio: true };
let BILL = { show: 'thermal', roll: '80' };
/* student offer (Admin → Marketing → Student offer). ids/cats empty = every product */
/* first order after signing up with a mobile number: a discount set by the admin (checked on the server) */
let WELCOME = { on: false, pct: 5, max: 100, min: 0, withCoupon: false, label: '' };
let STUDENT = { on: false, pct: 10, max: 100, min: 0, ids: ['exam'], cats: [], from: '', to: '', idCard: true, withCoupon: false, withOffer: true, perMonth: 2, label: 'Students get 10% off' };  /* which bill customers see on the website */
let CATS = [{"name": "Passport & Photos", "blurb": "Passport, visa and exam photos, and photo prints in every size.", "color": "#00a3e0", "size": "big1", "subs": []}, {"name": "Shraddhanjali", "blurb": "Memorial photos with name and dates, printed and framed. Same day near our studio.", "color": "#8a6d3b", "size": "k3", "subs": []}, {"name": "Mugs & Bottles", "blurb": "Photo mugs, magic mugs, heart handle mugs and bottles.", "color": "#0ea5e9", "size": "k2", "subs": []}, {"name": "Pillows & Bedsheets", "blurb": "Fur pillows, magic pillows, bedsheets and curtains.", "color": "#e11d74", "size": "k3", "subs": []}, {"name": "Frames", "blurb": "Photo frames, acrylic glass, tiles and customised frames.", "color": "#c08b5c", "size": "k2", "subs": []}, {"name": "Acrylic & Wooden Gifts", "blurb": "Acrylic photo frames, cut-outs and wooden engraving.", "color": "#6d5dfc", "size": "k2", "subs": []}, {"name": "Clocks & Calendars", "blurb": "Photo wall clocks and calendars.", "color": "#16a34a", "size": "k3", "subs": []}, {"name": "Apparel", "blurb": "T-shirts, couple tees, collar tees and caps.", "color": "#e6007e", "size": "k2", "subs": []}, {"name": "Kids & School", "blurb": "Lunch boxes, compass boxes, writing pads and piggy banks.", "color": "#2563eb", "size": "k3", "subs": []}, {"name": "Gifts", "blurb": "Keychains, mobile covers, wallets, bags and more.", "color": "#f59e0b", "size": "k3", "subs": []}, {"name": "Office & Corporate", "blurb": "Name badges, ID cards, pens and name plates.", "color": "#475569", "size": "k4", "subs": []}, {"name": "Signage", "blurb": "Flex banners, standees and canopies.", "color": "#111114", "size": "k4", "subs": []}];
/* frame themes: a PNG frame with a clear window; win = window position in % [left, top, width, height]; ids = products that offer it */
let FRAMES = [
  { id: 'classic-black', name: 'Classic black', src: 'img/frames/classic-black.png', win: [16.25, 12.04, 67.5, 75.93], ids: ['frame', 'shr'] },
  { id: 'golden-ornate', name: 'Golden ornate', src: 'img/frames/golden-ornate.png', win: [13.25, 9.81, 73.5, 80.37], ids: ['frame', 'shr'] },
  { id: 'natural-oak', name: 'Natural oak', src: 'img/frames/natural-oak.png', win: [7.5, 5.56, 85, 88.89], ids: ['frame', 'shr'] },
  { id: 'floral-pastel', name: 'Floral pastel', src: 'img/frames/floral-pastel.png', win: [13.75, 10.19, 72.5, 79.63], ids: ['frame'] }
];                  // category details: [{name, blurb, color, size, subs}]
const hr = h => { const x = Math.floor(h), m = Math.round((h - x) * 60); return (x % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (x < 12 ? ' am' : ' pm'); };

/* products sold by size (sqft): each side counts in whole feet, rounded up (2.3 ft = 3 ft); price = sq ft × rate of the material,
   at least the minimum charge; eyelets add a fixed charge per banner; "design by us" is charged once per line */
const SQ_DEF = { min: 100, eyelet: 20, design: 100, maxW: 10, maxH: 50 };
const sqOf = p => Object.assign({}, SQ_DEF, (p && p.sq) || {});
const sqFeet = v => Math.max(1, Math.ceil((+v || 0) - 1e-9));
const sqSize = sz => { sz = sz || {}; const w = +sz.w || 3, h = +sz.h || 2; return { w, h, fw: sqFeet(w), fh: sqFeet(h), area: sqFeet(w) * sqFeet(h), ey: !!sz.ey, ds: !!sz.ds }; };
function sqPrice(p, qi, sz) { const S = sqOf(p), z = sqSize(sz), rate = +p.q[qi][1] || 0; return Math.round(Math.max(z.area * rate, +S.min || 0) + (z.ey ? +S.eyelet || 0 : 0)); }
function sqCheck(p, sz) { const S = sqOf(p); sz = sz || {}; const w = +sz.w, h = +sz.h;
  if (!(w > 0) || !(h > 0)) return 'Please type the width and height in feet.';
  if (w < .5 || h < .5) return 'The smallest size is half a foot.';
  if (Math.min(w, h) > +S.maxW) return `We can print up to ${S.maxW} ft on the shorter side. Please make one side ${S.maxW} ft or less.`;
  if (Math.max(w, h) > +S.maxH) return `The longest side can be up to ${S.maxH} ft.`;
  return ''; }
const ftTxt = v => String(Math.round(+v * 100) / 100);
const sqText = (p, qi, sz) => { const z = sqSize(sz), t = p.q[qi] || []; return `${ftTxt(z.w)} × ${ftTxt(z.h)} ft (${z.area} sq ft) · ${t[2] || 'Flex'} @ ₹${t[1]}/sq ft${z.ey ? ' · with eyelets' : ' · no eyelets'}${z.ds ? ' · design by us' : ''}`; };
/* photo albums (alb): price = size price (includes al.min sheets) + extra sheets × per-sheet price of that size + cover + paper
   + gift box, minus a fixed amount when the customer sends ready designed pages. i.al = { s: sheets, c: cover, pa: paper, bx: box, own: ready pages } */
const AL_DEF = { min: 20, max: 60, step: 5, per: [], covers: [['Photo hardcover', 0]], papers: [['Glossy', 0]], box: 0, own: 0 };
const alOf = p => Object.assign({}, AL_DEF, (p && p.al) || {});
const alPer = (A, qi) => { const v = Array.isArray(A.per) ? A.per : [A.per]; return +(v[qi] != null ? v[qi] : v[v.length - 1]) || 0; };
const alSel = (p, al) => { const A = alOf(p); al = al || {}; return { s: al.s == null ? +A.min : Math.floor(+al.s), c: Math.floor(+al.c || 0), pa: Math.floor(+al.pa || 0), bx: !!al.bx && +A.box > 0, own: !!al.own }; };
function alPrice(p, qi, al) { const A = alOf(p), z = alSel(p, al), t = p.q[qi] || [1, 0], cv = A.covers[z.c] || A.covers[0] || ['', 0], pa = A.papers[z.pa] || A.papers[0] || ['', 0];
  return Math.max(0, Math.round(+t[1] + Math.max(0, z.s - A.min) * alPer(A, qi) + (+cv[1] || 0) + (+pa[1] || 0) + (z.bx ? +A.box : 0) - (z.own ? +A.own || 0 : 0))); }
function alCheck(p, al) { const A = alOf(p), z = alSel(p, al);
  if (!Number.isInteger(z.s) || z.s < A.min || z.s > A.max || (z.s - A.min) % (A.step || 1)) return `Please choose between ${A.min} and ${A.max} sheets.`;
  if (!A.covers[z.c]) return 'Please choose the cover again.';
  if (!A.papers[z.pa]) return 'Please choose the paper again.';
  if (al && al.bx && !(+A.box > 0)) return 'A gift box is not available for this album.';
  return ''; }
const alSheets = p => { const A = alOf(p), out = []; for (let s = +A.min; s <= +A.max; s += +A.step || 1) out.push(s); return out; };
const alText = (p, qi, al) => { const A = alOf(p), z = alSel(p, al), t = p.q[qi] || [];
  return `${t[2] || ''} · ${z.s} sheets (${z.s * 2} pages) · ${(A.covers[z.c] || [''])[0]} · ${(A.papers[z.pa] || [''])[0]} paper${z.bx ? ' · gift box' : ''} · ${z.own ? 'your ready pages' : 'designed by us'}`; };
/* business price group (school, college, company): rules = { pct: {category: %}, slabs: [{ id, qi, min, price }] }.
   A slab gives the price of one pack (or the rate per sq ft) from a quantity up; otherwise the category % off applies. */
function bizRate(p, qi, n, biz) {
  if (!biz || !p) return null; const S = (biz.slabs || []).filter(x => x.id === p.id && +x.qi === +qi && n >= +x.min).sort((a, b) => b.min - a.min)[0];
  if (S) return +S.price; const pct = +((biz.pct || {})[p.cat] || 0); if (pct > 0) { const base = p.sqft ? +p.q[qi][1] : unit(p, qi, 0); return Math.round(base * (100 - pct)) / 100; } return null; }
/* amount for one cart line */
const lineAmt = (p, i, biz) => {
  if (p && p.alb) { const pct = biz ? +((biz.pct || {})[p.cat] || 0) : 0, a = alPrice(p, i.qi, i.al) * Math.max(1, Math.floor(i.n || 1)); return pct > 0 ? Math.round(a * (100 - pct) / 100) : a; }
  const n = Math.max(1, Math.floor(i.n || 1)), r = biz ? bizRate(p, i.qi, n, biz) : null;
  if (r != null) { if (p.sqft) { const q = p.q.map((t, k) => k === +i.qi ? [t[0], r, t[2]] : t); return lineAmt(Object.assign({}, p, { q }), i); } return Math.round(r * n); }
  return lineAmtBase(p, i); };
const lineAmtBase = (p, i) => p && p.alb ? alPrice(p, i.qi, i.al) * Math.max(1, Math.floor(i.n || 1)) : p && p.sqft ? sqPrice(p, i.qi, i.sz) * Math.max(1, Math.floor(i.n || 1)) + (i.sz && i.sz.ds ? +sqOf(p).design || 0 : 0) : unit(p, i.qi, i.fi || 0) * Math.max(1, Math.floor(i.n || 1));
const unit = (p, qi, fi, sz) => { if (p.alb) return alPrice(p, qi, sz); if (p.sqft) return sqPrice(p, qi, sz); if (!p.fin) return p.q[qi][1]; const r = PR[p.q[qi][0]]; return fi === 1 ? r[1] : fi === 2 ? r[0] + r[2] : r[0]; };
const product = id => P.find(p => p.id === id);
/* items: [{id, qi, fi, n}] -> money, all rounded to whole rupees. opts.pickup: collected from the studio, no delivery fee */
const studentItem = i => { const S = STUDENT, p = product(i.id); if (!p) return false; return (!(S.ids || []).length && !(S.cats || []).length) || (S.ids || []).includes(p.id) || (S.cats || []).includes(p.cat); };
const ymd = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/* why the student offer cannot be used now ('' = it can) */
function studentWhy(items, now) { const S = STUDENT, today = ymd(now || Date.now());
  if (!S.on) return 'The student offer is not running right now.';
  if (S.from && today < S.from) return `The student offer starts on ${S.from.split('-').reverse().join('.')}.`;
  if (S.to && today > S.to) return 'The student offer has ended.';
  const L = (items || []).filter(studentItem); if (!L.length) return 'The student offer is not for the products in your cart.';
  const es = L.reduce((s, i) => s + lineAmt(product(i.id), i), 0);
  if (S.min && es < S.min) return `The student offer is for orders of ₹${S.min} or more on the offer products.`;
  return ''; }
/* automatic offers: flat ₹ off ({off}) or a percentage ({pct}, optional most ₹ {max}) above an order amount ({min}) */
const offAmt = (o, sub) => o.pct ? Math.min(Math.round(sub * o.pct / 100), +o.max || Infinity) : +o.off || 0;
const offTxt = o => o.pct ? `${o.pct}% off` : `₹${o.off} off`;
const offMax = () => { const pc = OFFERS.filter(o => o.pct); return pc.length ? Math.max(...pc.map(o => o.pct)) + '%' : '₹' + Math.max(0, ...OFFERS.map(o => +o.off || 0)); };
/* GST rate of one product: its own rate if the admin set one, else the shop rate.
   Clothes and other made-up textiles: the lower rate up to a sale value per piece (₹2,500), the higher rate above it. */
function gstOf(p, perPiece) {
  if (!p || p.gst == null || p.gst === '') return GST;
  let r = +p.gst; if (p.gstHi != null && p.gstHi !== '' && perPiece > (+p.gstLim || 2500)) r = +p.gstHi;
  return r / 100;
}
function totals(items, opts) {
  let sub = 0; const L = [];
  for (const i of items) {
    const p = product(i.id);
    if (!p || !p.q[i.qi]) throw new Error('Unknown product');
    const a = lineAmt(p, i, opts && opts.biz); sub += a; L.push({ p, a, n: Math.max(1, +i.n || 1) });
  }
  const stu = !!(opts && opts.student) && !studentWhy(items, opts.now);
  const offer = stu && !STUDENT.withOffer ? null : OFFERS.filter(o => sub >= o.min).sort((a, b) => offAmt(b, sub) - offAmt(a, sub))[0] || null;
  const disc = offer ? Math.min(offAmt(offer, sub), sub) : 0;
  /* student discount on the offer products only, up to the most set by the admin */
  let sdisc = 0;
  if (stu) { const es = items.filter(studentItem).reduce((s, i) => s + lineAmt(product(i.id), i, opts && opts.biz), 0); sdisc = Math.round(es * (+STUDENT.pct || 0) / 100); if (+STUDENT.max) sdisc = Math.min(sdisc, +STUDENT.max); sdisc = Math.max(0, Math.min(sdisc, sub - disc)); }
  /* coupon: {code, type: 'flat' | 'pct', value, max, min} checked by the server before it is used */
  let wdisc = 0; const wel = !!(opts && opts.welcome && WELCOME.on && !stu && sub >= (+WELCOME.min || 0));
  if (wel) { wdisc = Math.round((sub - disc - sdisc) * (+WELCOME.pct || 0) / 100); if (+WELCOME.max) wdisc = Math.min(wdisc, +WELCOME.max); wdisc = Math.max(0, Math.min(wdisc, sub - disc - sdisc)); }
  /* welcome offer and coupon cannot be joined: the customer gets whichever saves more */
  const cpOf = (c, b) => { if (!c || sub < (c.min || 0)) return 0; let v = c.type === 'pct' ? Math.round(b * c.value / 100) : Math.round(c.value); if (c.max) v = Math.min(v, c.max); return Math.max(0, Math.min(v, b)); };
  if (wdisc && !WELCOME.withCoupon && opts && opts.coupon && cpOf(opts.coupon, sub - disc - sdisc) > wdisc) wdisc = 0;
  const c = (stu && !STUDENT.withCoupon) || (wdisc && !WELCOME.withCoupon) ? null : opts && opts.coupon, base = sub - disc - sdisc - wdisc;
  let cdisc = 0;
  if (c && sub >= (c.min || 0)) { cdisc = c.type === 'pct' ? Math.round(base * c.value / 100) : Math.round(c.value); if (c.max) cdisc = Math.min(cdisc, c.max); cdisc = Math.max(0, Math.min(cdisc, base)); }
  /* discounts are shared across the lines by value, then each line is taxed at its own rate */
  const f = sub ? (base - cdisc) / sub : 0, TX = {};
  for (const l of L) { const v = l.a * f, r = gstOf(l.p, v / l.n), k = String(Math.round(r * 1000) / 10); TX[k] = (TX[k] || 0) + v; }
  const taxes = Object.keys(TX).map(k => ({ rate: +k, taxable: Math.round(TX[k]), tax: Math.round(TX[k] * +k / 100) })).filter(x => x.taxable > 0).sort((a, b) => a.rate - b.rate);
  const gst = taxes.reduce((s2, x) => s2 + x.tax, 0), ship = sub && !(opts && opts.pickup) ? (opts && opts.pin ? shipFee(opts.method, opts.pin, sub) : (opts && opts.method && opts.method !== 'local' ? shipFee(opts.method, '', sub) : (+SHIP.free > 0 && sub >= +SHIP.free ? 0 : DELIVERY))) : 0;
  return { sub, disc, offer, sdisc, wdisc, welcome: !!wdisc, student: stu, coupon: cdisc ? c : null, cdisc, gst, taxes, ship, total: base - cdisc + gst + ship };
}
function km(lat1, lng1, lat2, lng2) {
  const R = 6371, r = x => x * Math.PI / 180, dLa = r(lat2 - lat1), dLo = r(lng2 - lng1);
  const a = Math.sin(dLa / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
/* the area a pincode belongs to (longest match wins), on or off */
function areaOfPin(pin) {
  const v = String(pin == null ? '' : pin).trim(); if (!v) return null; let best = null, len = 0;
  AREAS.forEach(a => (a.pins || []).forEach(p => { p = String(p); if (p && v.startsWith(p) && p.length > len) { best = a; len = p.length; } }));
  return best;
}
const areaFee = pin => { const a = areaOfPin(pin); return a && a.on && a.fee != null && a.fee !== '' ? +a.fee : DELIVERY; };
const onAreas = () => AREAS.filter(a => a.on);
/* a map pin is fine if it is inside any delivery area that has a map circle (no circles set = the pincode decides) */
const inZone = (lat, lng) => { if (SHIP.courier && SHIP.courier.on) return lat > 6 && lat < 38 && lng > 68 && lng < 98; const C = onAreas().filter(a => a.lat != null && a.lng != null && a.km); return !C.length || C.some(a => km(lat, lng, a.lat, a.lng) <= a.km); };
const areaNames = () => onAreas().map(a => a.name).join(', ');
/* Indian states and union territories, and a best guess from the pincode (customer can change it) */
const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
const PIN_STATE = [['396', 'Dadra and Nagar Haveli and Daman and Diu', /^396(1|2)[0-3]/], ['36', 'Gujarat'], ['37', 'Gujarat'], ['38', 'Gujarat'], ['39', 'Gujarat'], ['11', 'Delhi'], ['12', 'Haryana'], ['13', 'Haryana'], ['160', 'Chandigarh'], ['14', 'Punjab'], ['15', 'Punjab'], ['16', 'Punjab'], ['17', 'Himachal Pradesh'], ['194', 'Ladakh'], ['18', 'Jammu and Kashmir'], ['19', 'Jammu and Kashmir'],
  ['246', 'Uttarakhand'], ['248', 'Uttarakhand'], ['249', 'Uttarakhand'], ['263', 'Uttarakhand'], ['20', 'Uttar Pradesh'], ['21', 'Uttar Pradesh'], ['22', 'Uttar Pradesh'], ['23', 'Uttar Pradesh'], ['24', 'Uttar Pradesh'], ['25', 'Uttar Pradesh'], ['26', 'Uttar Pradesh'], ['27', 'Uttar Pradesh'], ['28', 'Uttar Pradesh'],
  ['30', 'Rajasthan'], ['31', 'Rajasthan'], ['32', 'Rajasthan'], ['33', 'Rajasthan'], ['34', 'Rajasthan'], ['403', 'Goa'], ['40', 'Maharashtra'], ['41', 'Maharashtra'], ['42', 'Maharashtra'], ['43', 'Maharashtra'], ['44', 'Maharashtra'], ['49', 'Chhattisgarh'], ['45', 'Madhya Pradesh'], ['46', 'Madhya Pradesh'], ['47', 'Madhya Pradesh'], ['48', 'Madhya Pradesh'],
  ['50', 'Telangana'], ['51', 'Andhra Pradesh'], ['52', 'Andhra Pradesh'], ['53', 'Andhra Pradesh'], ['56', 'Karnataka'], ['57', 'Karnataka'], ['58', 'Karnataka'], ['59', 'Karnataka'], ['605', 'Puducherry'], ['6825', 'Lakshadweep'], ['60', 'Tamil Nadu'], ['61', 'Tamil Nadu'], ['62', 'Tamil Nadu'], ['63', 'Tamil Nadu'], ['64', 'Tamil Nadu'], ['65', 'Tamil Nadu'], ['66', 'Tamil Nadu'], ['67', 'Kerala'], ['68', 'Kerala'], ['69', 'Kerala'],
  ['737', 'Sikkim'], ['744', 'Andaman and Nicobar Islands'], ['70', 'West Bengal'], ['71', 'West Bengal'], ['72', 'West Bengal'], ['73', 'West Bengal'], ['74', 'West Bengal'], ['75', 'Odisha'], ['76', 'Odisha'], ['77', 'Odisha'], ['78', 'Assam'], ['790', 'Arunachal Pradesh'], ['791', 'Arunachal Pradesh'], ['792', 'Arunachal Pradesh'], ['793', 'Meghalaya'], ['794', 'Meghalaya'], ['795', 'Manipur'], ['796', 'Mizoram'], ['797', 'Nagaland'], ['798', 'Nagaland'], ['799', 'Tripura'],
  ['814', 'Jharkhand'], ['815', 'Jharkhand'], ['816', 'Jharkhand'], ['82', 'Jharkhand'], ['83', 'Jharkhand'], ['80', 'Bihar'], ['81', 'Bihar'], ['84', 'Bihar'], ['85', 'Bihar']];
function stateOfPin(pin) { pin = String(pin || ''); if (!/^[1-9]\d{5}$/.test(pin)) return ''; let best = null; for (const [p, st, re] of PIN_STATE) if (pin.startsWith(p) && (!re || re.test(pin)) && (!best || p.length > best[0].length)) best = [p, st]; return best ? best[1] : ''; }
/* cities we suggest while typing (the customer can type any city) */
const CITIES = ['Surendranagar', 'Wadhwan', 'Joravarnagar', 'Ratanpar', 'Limbdi', 'Chotila', 'Dhrangadhra', 'Halvad', 'Sayla', 'Muli', 'Lakhtar', 'Thangadh', 'Ahmedabad', 'Gandhinagar', 'Rajkot', 'Morbi', 'Wankaner', 'Botad', 'Jamnagar', 'Bhavnagar', 'Vadodara', 'Surat', 'Anand', 'Nadiad', 'Mehsana', 'Patan', 'Palanpur', 'Bhuj', 'Gandhidham', 'Junagadh', 'Amreli', 'Porbandar', 'Veraval', 'Navsari', 'Valsad', 'Vapi', 'Bharuch', 'Godhra', 'Dahod', 'Himmatnagar', 'Mumbai', 'Pune', 'Delhi', 'Jaipur', 'Udaipur', 'Indore', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata'];
const cityOf = pin => { const a = pin ? areaOfPin(pin) : null; return a ? a.name : ''; };
const isGuj = pin => /^3[6-9]\d{4}$/.test(String(pin || ''));
const pinOk = pin => /^[1-9]\d{5}$/.test(String(pin || ''));
/* home delivery methods for a pincode (no pincode = what we offer in general), with the charge for this order amount */
function homeMethods(pin, sub) {
  const out = [], a = pin ? areaOfPin(pin) : null, local = !pin || (a && a.on), S = SHIP, P2 = S.porter || {}, C = S.courier || {}, free = (f, n) => f > 0 && sub >= f ? 0 : n;
  if (S.home !== false && local) out.push({ id: 'local', name: S.localName || 'Home delivery', fee: free(+S.free || 0, pin ? areaFee(pin) : DELIVERY), note: S.localNote || (areaNames() ? `In ${areaNames()}` : ''), cod: true, urgent: true });
  if (P2.on && local) out.push({ id: 'porter', name: P2.name || 'Porter', fee: free(+P2.free || 0, +P2.fee || 0), note: P2.note || '', cod: !!P2.cod });
  const covered = C.cover === 'gujarat' ? (!pin || isGuj(pin)) : (!pin || pinOk(pin));
  if (C.on && covered && (!pin || !out.length)) { const g = !pin || isGuj(pin); out.push({ id: 'courier', name: C.name || 'Courier', fee: free(+C.free || 0, g ? +C.feeGuj || 0 : +C.feeOther || 0), days: g ? +C.dGuj || 4 : +C.dOther || 7, note: C.note || '', cod: !!C.cod, from: !pin && +C.feeOther !== +C.feeGuj ? Math.min(+C.feeGuj || 0, +C.feeOther || 0) : null }); }
  return out;
}
const shipFee = (method, pin, sub) => { const m = homeMethods(pin, sub).find(x => x.id === (method || 'local')) || homeMethods(pin, sub)[0]; return m ? m.fee : areaFee(pin); };
const studioKm = a => (a && a.lat != null && a.lng != null) ? km(a.lat, a.lng, STUDIO.lat, STUDIO.lng) : null;
/* '' when urgent delivery is possible, otherwise the reason to show the customer */
function urgentWhy(items, addr, t) {
  if (!SHIP.urgent) return 'Urgent delivery is not available right now.';
  if (!items.length || !items.every(i => URGENT.ids.includes(i.id))) return `Urgent delivery is only for ${P.filter(p => URGENT.ids.includes(p.id)).map(p => p.n.toLowerCase()).join(' and ') || 'some products'} orders.`;
  const ar = addr && areaOfPin(addr.pin); if (ar && ar.urgent === false) return `Urgent delivery is not available in ${ar.name}.`;
  const d = studioKm(addr);
  if (d == null) return `Pin your address on the map to check urgent delivery (within ${URGENT.km} km of our studio).`;
  if (d > URGENT.km) return `Urgent delivery is within ${URGENT.km} km of our studio. Your address is ${d.toFixed(1)} km away.`;
  const h = new Date(t).getHours() + new Date(t).getMinutes() / 60;
  if (h < HOURS.open || h > HOURS.close - URGENT.mins / 60) return `Urgent delivery runs only in shop hours, ${hr(HOURS.open)} to ${hr(HOURS.close)}.`;
  return '';
}
/* Quick items (passport, visa, plain prints up to 8x12) are delivered within 2 hours in shop hours; others next day by 7 pm */
const quick = i => { const p = product(i.id); return !!p && (p.fast || (p.fin && (i.fi || 0) !== 1 && i.qi <= 3)); };
const quickOld = i => i.id === 'pp' || i.id === 'exam' || i.id === 'shr' || i.id === 'visa' || (i.id === 'prt' && (i.fi || 0) !== 1 && i.qi <= 3);
function eta(items, placed, urgent, extraDays) {
  if (urgent) return placed + URGENT.mins * 60e3;
  if (extraDays > 0) { const b = eta(items, placed), n = new Date(b); n.setDate(n.getDate() + extraDays); n.setHours(19, 0, 0, 0); return n.getTime(); }
  const d = new Date(placed), h = d.getHours() + d.getMinutes() / 60;
  if (items.every(quick)) {
    if (h >= HOURS.open && h <= HOURS.close - 2) return placed + 2 * 3600e3;
    const n = new Date(d); if (h > HOURS.close - 2) n.setDate(n.getDate() + 1); n.setHours(HOURS.open + 2, 0, 0, 0); return n.getTime();
  }
  /* products that take longer (set "days" on the product): ready by 7 pm that many days later */
  const days = Math.max(1, ...items.map(it => { const p = P.find(x => x.id === it.id); return p && p.days > 1 ? p.days : 1; }));
  const n = new Date(d); n.setDate(n.getDate() + days); n.setHours(19, 0, 0, 0); return n.getTime();
}
/* Order steps, in order. 'pending' and 'cancelled' sit outside the line. */
const STEPS = [
  ['placed', 'Order placed'], ['confirmed', 'Payment confirmed'], ['printing', 'Printing'],
  ['ready', 'Packed'], ['out', 'Out for delivery'], ['delivered', 'Delivered']
];


/* Billing: shown on every invoice. Fill gstin (and change address/phone/email) before going live. */
let BRAND = {
  name: 'MYPRINTINGO',
  tag: 'Online Printing & E-commerce Brand',
  by: 'A brand operated by ADRITI ENTERPRISE',
  legal: 'ADRITI ENTERPRISE',
  gstin: '',                       // e.g. '24ABCDE1234F1Z5'
  address: STUDIO.address + ', Gujarat',
  phone: '+91 96874 24555',
  email: 'hello@myprintingo.com',
  web: 'www.myprintingo.com'
};
const INV_CSS = `.inv *{box-sizing:border-box}.inv div,.inv b{margin:0}.inv{font-family:Inter,Arial,sans-serif;color:#111;max-width:780px;margin:0 auto;background:#fff;font-size:13px;line-height:1.45}
.inv .vih{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;padding-bottom:14px;border-bottom:3px solid #111}
.inv .vbn{font-family:'Archivo Black',Archivo,Arial,sans-serif;font-size:30px;letter-spacing:-.5px;line-height:1}
.inv .vbt{font-weight:700;margin-top:4px}.inv .vbb{color:#555;font-weight:400;font-size:12px}
.inv .vcm{display:flex;height:4px;margin:0 0 14px}.inv .vcm i{flex:1}
.inv .vtt{text-align:right}.inv .vtt b{display:block;font-size:18px;letter-spacing:1px}
.inv .vpt{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:14px 0}
.inv .vpt div{border:1px solid #ddd;border-radius:8px;padding:10px 12px}.inv .vpt small{display:block;color:#e6007e;font-weight:700;font-size:11px;letter-spacing:.5px;text-transform:uppercase;margin-bottom:3px}
.inv table{width:100%;border-collapse:collapse}.inv th{background:#111;color:#fff;text-align:left;padding:7px 8px;font-size:12px}
.inv td{padding:7px 8px;border-bottom:1px solid #e5e5e5;vertical-align:top}.inv .vr{text-align:right;white-space:nowrap}
.inv .vtot{margin-left:auto;width:300px;margin-top:10px}.inv .vtot td{border:0;padding:4px 8px}.inv .vtot .vg td{border-top:2px solid #111;font-weight:800;font-size:15px;padding-top:7px}
.inv .vwd{margin-top:10px;padding:8px 12px;background:#f5f5f5;border-radius:6px}
.inv .vft{display:flex;justify-content:space-between;align-items:flex-end;margin-top:28px;font-size:12px;color:#555}
.inv .vsg{text-align:center;color:#111}.inv .vsg span{display:block;border-top:1px solid #111;margin-top:34px;padding-top:4px;min-width:180px}
.inv .vsm{font-size:11px;color:#777}`;
const ie = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN');
function words(n) {
  n = Math.round(n || 0); if (!n) return 'Zero';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = x => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '');
  const three = x => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
  const out = []; const cr = Math.floor(n / 1e7), lk = Math.floor(n / 1e5) % 100, th = Math.floor(n / 1e3) % 100, rest = n % 1000;
  if (cr) out.push(three(cr) + ' Crore'); if (lk) out.push(two(lk) + ' Lakh'); if (th) out.push(two(th) + ' Thousand'); if (rest) out.push(three(rest));
  return out.join(' ');
}
const optText = (p, qi, fi, sz) => { const t = p.q[qi]; if (!t) return ''; if (p.alb) return alText(p, qi, sz); if (p.sqft) return sqText(p, qi, sz); if (p.fin) return String(t[0]).replace('x', '×') + ' in · ' + FIN[fi || 0]; return t[2] || (t[0] + ' ' + p.u); };
/* Invoice markup for one order (used by the website and the admin panel) */
function billData(o) {
  /* prices saved with the order win, so a later price change never changes an old bill */
  const items = (o.items || []).map(i => { const p = product(i.id), n = i.n || 1; const rate = i.amount != null ? i.amount / n : p ? unit(p, i.qi || 0, i.fi || 0) : 0;
    return { name: i.name || (p ? p.n : i.id), opt: i.opt || (p ? optText(p, i.qi || 0, i.fi || 0, p && p.alb ? i.al : i.sz) : ''), txt: i.txt || '', n, rate, amt: rate * n }; });
  const sub = o.sub != null ? o.sub : items.reduce((s, i) => s + i.amt, 0), disc = o.disc || 0, sdisc = (o.sdisc || 0), wdisc = o.wdisc || 0, cdisc = o.cdisc || 0, gst = o.gst || 0, ship = o.ship || 0;
  const total = o.total != null ? o.total : sub - disc - sdisc - wdisc - cdisc + gst + ship, cg = Math.floor(gst / 2), sg = gst - cg;
  const d = new Date(o.created || Date.now()), dt = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const a = o.address || {}, addr = [a.house, a.area, a.landmark && ('near ' + a.landmark), ((a.city || cityOf(a.pin)) + (a.state && a.state !== 'Gujarat' ? ', ' + a.state : '') + ' ' + (a.pin || '')).trim()].filter(Boolean).join(', ');
  const paid = o.payStatus === 'paid' ? 'Paid online' : o.payMode === 'cod' ? (o.delivery === 'pickup' ? 'Pay at studio' : 'Cash on delivery') : 'Payment pending';
  /* goods sent to another state: IGST instead of CGST + SGST (our studio is in Gujarat) */
  const igst = o.delivery !== 'pickup' && (a.state ? a.state !== 'Gujarat' : /^\d{6}$/.test(String(a.pin || '')) && !isGuj(a.pin));
  const T = Array.isArray(o.taxes) && o.taxes.length ? o.taxes : [{ rate: GST * 100, tax: gst }];
  const taxRows = igst ? T.map(x => ['IGST ' + x.rate + '%', x.tax]) : T.flatMap(x => { const c2 = Math.floor(x.tax / 2); return [['CGST ' + x.rate / 2 + '%', c2], ['SGST ' + x.rate / 2 + '%', x.tax - c2]]; });
  const shipLabel = o.delivery === 'pickup' ? 'Delivery (pickup)' : 'Delivery' + (o.shipName ? ' · ' + o.shipName : ' charges');
  return { items, sub, disc, sdisc, wdisc, cdisc, code: o.couponCode || '', gst, ship, total, cg, sg, d, dt, addr, paid, igst, taxRows, shipLabel };
}
function invoice(o) {
  const { items, sub, disc, sdisc, wdisc, cdisc, code, gst, ship, total, cg, sg, dt, addr, paid, igst, taxRows, shipLabel } = billData(o);
  return `<div class="inv">
<div class="vcm"><i style="background:#00a0e3"></i><i style="background:#e6007e"></i><i style="background:#ffd400"></i><i style="background:#111"></i></div>
<div class="vih"><div><div class="vbn">${ie(BRAND.name)}</div><div class="vbt">${ie(BRAND.tag)}</div><div class="vbb">${ie(BRAND.by)}</div></div>
<div class="vtt"><b>${BRAND.gstin ? 'TAX INVOICE' : 'INVOICE'}</b>Invoice no: <strong>${ie(o.id)}</strong><br>Date: ${ie(dt)}<br>${ie(paid)}</div></div>
<div class="vpt"><div><small>Sold by</small>${ie(BRAND.legal)}<br>${ie(BRAND.address)}<br>${BRAND.gstin ? 'GSTIN: <b>' + ie(BRAND.gstin) + '</b><br>' : ''}Phone: ${ie(BRAND.phone)} · ${ie(BRAND.email)}</div>
<div><small>Bill to</small>${o.biz && o.biz.org ? `<b>${ie(o.biz.org)}</b><br>${o.biz.gstin ? 'GSTIN: <b>' + ie(o.biz.gstin) + '</b><br>' : ''}Attn: ${ie(o.name || '')}<br>` : `<b>${ie(o.name || 'Customer')}</b><br>`}${o.biz && o.biz.po ? 'PO: ' + ie(o.biz.po) + '<br>' : ''}Mobile: ${ie(o.mobile || '')}<br>${o.delivery === 'pickup' ? 'Pick up from studio' : ie(addr)}${o.delivery === 'urgent' ? '<br><b>Urgent delivery</b>' : ''}${igst ? '<br>Place of supply: outside Gujarat' : ''}${o.partner && o.partner.awb ? '<br>Courier tracking no: <b>' + ie(o.partner.awb) + '</b>' : ''}</div></div>
<table><thead><tr><th style="width:28px">#</th><th>Item</th><th class="vr">Qty</th><th class="vr">Rate</th><th class="vr">Amount</th></tr></thead><tbody>
${items.map((i, k) => `<tr><td>${k + 1}</td><td><b>${ie(i.name)}</b><br><span class="vsm">${ie(i.opt)}${i.txt ? ' · ' + ie(i.txt) : ''}</span></td><td class="vr">${i.n}</td><td class="vr">${inr(i.rate)}</td><td class="vr">${inr(i.amt)}</td></tr>`).join('')}
</tbody></table>
<table class="vtot"><tr><td>Subtotal</td><td class="vr">${inr(sub)}</td></tr>
${disc ? `<tr><td>Offer discount</td><td class="vr">− ${inr(disc)}</td></tr>` : ''}${sdisc ? `<tr><td>Student discount</td><td class="vr">− ${inr(sdisc)}</td></tr>` : ''}${wdisc ? `<tr><td>Welcome offer (first order)</td><td class="vr">− ${inr(wdisc)}</td></tr>` : ''}${cdisc ? `<tr><td>Coupon ${ie(code)}</td><td class="vr">− ${inr(cdisc)}</td></tr>` : ''}
<tr><td>Taxable value</td><td class="vr">${inr(sub - disc - sdisc - wdisc - cdisc)}</td></tr>
${taxRows.map(([l, v]) => `<tr><td>${l}</td><td class="vr">${inr(v)}</td></tr>`).join('')}
<tr><td>${ie(shipLabel)}</td><td class="vr">${ship ? inr(ship) : 'Free'}</td></tr>
<tr class="vg"><td>Total</td><td class="vr">${inr(total)}</td></tr></table>
<div class="vwd">Amount in words: <b>Rupees ${ie(words(total))} only</b></div>
<div class="vft"><div>Thank you for ordering from ${ie(BRAND.name)}<br>${ie(BRAND.web)} · ${ie(BRAND.phone)}<br><span class="vsm">This is a computer-generated invoice.</span></div>
<div class="vsg">For ${ie(BRAND.legal)}<span>Authorised signatory</span></div></div></div>`;
}

/* Thermal printer receipt (80 mm or 58 mm roll) */
const THERM_CSS = `.thr{font-family:'DejaVu Sans Mono',Consolas,'Courier New',monospace;color:#000;background:#fff;font-size:12px;line-height:1.35;margin:0 auto;padding:3mm 2mm}
.thr.w80{width:72mm}.thr.w58{width:48mm;font-size:10.5px}
.thr .c{text-align:center}.thr .bn{font-size:1.6em;font-weight:800;letter-spacing:.5px}.thr .b{font-weight:800}
.thr hr{border:0;border-top:1px dashed #000;margin:5px 0}.thr hr.d{border-top:2px solid #000}
.thr table{width:100%;border-collapse:collapse}.thr td{padding:1px 0;vertical-align:top}.thr .r{text-align:right;white-space:nowrap;padding-left:4px}
.thr .s{font-size:.9em}.thr .tot td{font-size:1.25em;font-weight:800;padding:3px 0}`;
function thermal(o, w) {
  const { items, sub, disc, sdisc, wdisc, cdisc, code, ship, total, cg, sg, d, addr, paid, taxRows } = billData(o);
  const dt = d.toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const row = (a, b, cls) => `<tr${cls ? ' class="' + cls + '"' : ''}><td>${a}</td><td class="r">${b}</td></tr>`;
  return `<div class="thr ${w === 58 ? 'w58' : 'w80'}">
<div class="c"><div class="bn">${ie(BRAND.name)}</div><div class="b">${ie(BRAND.tag)}</div><div class="s">${ie(BRAND.by)}</div>
<div class="s">${ie(BRAND.address)}<br>Ph: ${ie(BRAND.phone)}${BRAND.gstin ? '<br>GSTIN: ' + ie(BRAND.gstin) : ''}</div></div>
<hr><div class="c b">${BRAND.gstin ? 'TAX INVOICE' : 'INVOICE'}</div>
<table>${row('Bill: <b>' + ie(o.id) + '</b>', '')}${row(ie(dt), '')}</table>
${o.biz && o.biz.org ? `<div><b>${ie(o.biz.org)}</b>${o.biz.gstin ? '<br>GSTIN ' + ie(o.biz.gstin) : ''}</div>` : ''}<div>${ie(o.name || 'Customer')} · ${ie(o.mobile || '')}</div>${o.biz && o.biz.po ? `<div>PO: ${ie(o.biz.po)}</div>` : ''}
<div class="s">${o.delivery === 'pickup' ? 'Pick up from studio' : (o.delivery === 'urgent' ? '<b>URGENT</b> · ' : '') + ie(addr)}</div>
<hr><table><tr class="b"><td>Item</td><td class="r">Qty</td><td class="r">Amt</td></tr>
${items.map(i => `<tr><td>${ie(i.name)}<div class="s">${ie(i.opt)}${i.txt ? ' · ' + ie(i.txt) : ''} @${i.rate}</div></td><td class="r">${i.n}</td><td class="r">${i.amt}</td></tr>`).join('')}</table>
<hr><table>${row('Subtotal', sub)}${disc ? row('Offer discount', '-' + disc) : ''}${sdisc ? row('Student discount', '-' + sdisc) : ''}${wdisc ? row('Welcome offer', '-' + wdisc) : ''}${cdisc ? row('Coupon ' + ie(code), '-' + cdisc) : ''}${taxRows.map(([l, v]) => row(l, v)).join('')}${row('Delivery', ship || (o.delivery === 'pickup' ? 'Pickup' : 0))}</table>
<hr class="d"><table>${row('TOTAL', inr(total), 'tot')}</table><hr class="d">
<div>${ie(paid)}</div><div class="s">Rupees ${ie(words(total))} only</div>
<hr><div class="c s">Thank you! ${ie(BRAND.web)}</div></div>`;
}

/* ---------- validation rules: the same rules run in the browser and on the server ----------
   Each rule returns '' when the value is fine, or a short message that tells the customer how to fix it. */
const LIM = {
  name: [2, 60], password: [6, 64], house: [2, 120], area: [3, 160], landmark: 120, note: 300, cfField: 60, itemText: 900,
  email: 80, quoteNote: 500, quoteQty: [100, 1000000], search: 80, filesPerOrder: 60, fileMB: 50, minImagePx: 200
};
const FILE_EXT = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif', 'bmp', 'tif', 'tiff', 'pdf', 'psd', 'cdr', 'ai'];
const BAD_CHARS = /[<>{}\\\u0000-\u001f\u007f]/;
const V = {
  digits: s => String(s == null ? '' : s).replace(/\D/g, ''),
  /* "+91 98250 00000", "098250-00000" -> "9825000000" */
  mobileOf: s => { let d = V.digits(s); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d.startsWith('0')) d = d.slice(1); return d; },
  squash: s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim(),
  name(s, label, optional) {
    const v = V.squash(s), L = label || 'name';
    if (!v) return optional ? '' : `Please enter your ${L}.`;
    if (v.length < LIM.name[0]) return `The ${L} is too short. Please enter at least ${LIM.name[0]} letters.`;
    if (v.length > LIM.name[1]) return `The ${L} is too long. Please keep it under ${LIM.name[1]} characters.`;
    if (!/^[\p{L}\p{M}][\p{L}\p{M} .'\-]*$/u.test(v)) return `The ${L} can have only letters, spaces, dots ( . ), hyphens ( - ) and apostrophes ( ' ).`;
    return '';
  },
  mobile(s, label, optional) {
    const raw = String(s == null ? '' : s).trim(), d = V.mobileOf(raw), L = label || 'mobile number';
    if (!raw) return optional ? '' : `Please enter your ${L}.`;
    if (/[^\d\s+\-()]/.test(raw)) return `The ${L} can have only numbers.`;
    if (d.length !== 10) return `The ${L} must be 10 digits. You entered ${d.length}.`;
    if (!/^[6-9]/.test(d)) return `Indian mobile numbers start with 6, 7, 8 or 9. Please check the ${L}.`;
    if (/^(\d)\1{9}$/.test(d)) return `Please enter a real ${L}.`;
    return '';
  },
  password(s, mobile) {
    const v = String(s == null ? '' : s);
    if (!v) return 'Please enter a password.';
    if (v.length < LIM.password[0]) return `The password must be at least ${LIM.password[0]} characters. Yours has ${v.length}.`;
    if (v.length > LIM.password[1]) return `The password is too long. Please keep it under ${LIM.password[1]} characters.`;
    if (!v.trim()) return 'The password cannot be only spaces.';
    if (mobile && v === V.mobileOf(mobile)) return 'Please do not use your mobile number as the password.';
    return '';
  },
  loginPassword: s => !String(s == null ? '' : s) ? 'Please enter your password.' : String(s).length > LIM.password[1] ? 'This password is too long. Please check it.' : '',
  samePassword: (a, b) => !b ? 'Please type the password again.' : a !== b ? 'The two passwords are not the same. Please type them again.' : '',
  otp(s) { const d = String(s == null ? '' : s).trim(); if (!d) return 'Please enter the 6 digit code from the SMS.'; if (!/^\d{6}$/.test(d)) return 'The code must be exactly 6 digits.'; return ''; },
  email(s, optional) {
    const v = String(s == null ? '' : s).trim();
    if (!v) return optional ? '' : 'Please enter your email address.';
    if (v.length > LIM.email) return 'This email address is too long.';
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) return 'Please enter a valid email address, like name@gmail.com.';
    return '';
  },
  pin(s) {
    const v = String(s == null ? '' : s).trim();
    if (!v) return 'Please enter the 6 digit pincode.';
    if (!/^\d+$/.test(v)) return 'The pincode can have only numbers.';
    if (v.length !== 6) return `The pincode must be 6 digits. You entered ${v.length}.`;
    if (homeMethods(v, 0).length) return '';
    if (SHIP.courier && SHIP.courier.on && SHIP.courier.cover === 'gujarat' && !isGuj(v)) return `We deliver only in Gujarat by courier. Pincode ${v} is outside Gujarat. You can pick up from our studio.`;
    const a = areaOfPin(v);
    if (a && !a.on) return `Sorry, we do not deliver to ${a.name} right now. You can pick up your order from our studio.`;
    if (!a) return onAreas().length ? `Delivery to pincode ${v} is coming soon. We deliver in ${areaNames()} right now. You can also pick up from our studio.` : 'Home delivery is not available right now. You can pick up your order from our studio.';
    return '';
  },
  text(s, label, min, max, optional) {
    const v = V.squash(s);
    if (!v) return optional ? '' : `Please enter the ${label}.`;
    if (min && v.length < min) return `The ${label} is too short. Please add a little more detail.`;
    if (v.length > max) return `The ${label} is too long. Please keep it under ${max} characters (now ${v.length}).`;
    if (BAD_CHARS.test(v)) return `The ${label} cannot have these characters: < > { } \\`;
    if (!/[\p{L}\p{N}]/u.test(v)) return `Please enter a proper ${label}.`;
    return '';
  },
  house: s => V.text(s, 'house / flat number and building', LIM.house[0], LIM.house[1]),
  area: s => V.text(s, 'society, street or area', LIM.area[0], LIM.area[1]),
  landmark: s => V.text(s, 'landmark', 0, LIM.landmark, true),
  state: s => !String(s || '').trim() ? 'Please choose your state.' : STATES.includes(String(s).trim()) ? '' : 'Please choose your state from the list.',
  country: s => !s || String(s).trim() === 'India' ? '' : 'We deliver only in India right now.',
  city: (s, pin) => { const a = pin ? areaOfPin(pin) : null; if (a && a.on && !String(s || '').trim()) return ''; return V.text(s, 'city', 2, 40); },
  note: s => V.text(s, 'note', 0, LIM.note, true),
  qty(s) {
    const v = String(s == null ? '' : s).trim();
    if (!v) return 'Please enter the quantity.';
    if (!/^\d+$/.test(v)) return 'The quantity must be a whole number, like 500.';
    const n = +v;
    if (n < LIM.quoteQty[0]) return `Bulk rates start at ${LIM.quoteQty[0]} pieces. For fewer pieces, please order from the shop.`;
    if (n > LIM.quoteQty[1]) return `For more than ${LIM.quoteQty[1].toLocaleString('en-IN')} pieces, please call us.`;
    return '';
  },
  /* dates typed in the customized frame / shraddhanjali form (yyyy-mm-dd) */
  date(s, label, opts) {
    const v = String(s == null ? '' : s).trim(); opts = opts || {};
    if (!v) return '';
    const dt = new Date(v + 'T00:00');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(dt.getTime()) || dt.getDate() !== +v.slice(8, 10)) return `Please choose a correct ${label}.`;
    const y = +v.slice(0, 4);
    if (y < 1900 || y > 2100) return `Please check the year of the ${label}.`;
    if (opts.past && new Date(v + 'T00:00') > new Date()) return `The ${label} cannot be in the future.`;
    return '';
  },
  /* one uploaded file: name + size (+ mime type if known) */
  file(name, size, type) {
    const n = String(name || ''), ext = (n.split('.').pop() || '').toLowerCase();
    if (!n.includes('.') || !FILE_EXT.includes(ext)) return `“${n || 'This file'}” is not a photo or design file. Please choose JPG, PNG, HEIC, PDF, PSD, CDR or AI.`;
    if (!size) return `“${n}” is empty (0 bytes). Please choose the file again.`;
    if (size > LIM.fileMB * 1048576) return `“${n}” is ${Math.round(size / 1048576)} MB. Each file can be up to ${LIM.fileMB} MB. Please send a smaller copy.`;
    if (type && /^(video|audio|text)\//.test(type)) return `“${n}” is not a photo or design file.`;
    return '';
  }
};

const CAT = { alOf, alPrice, alCheck, alText, alSheets, gstOf, offAmt, offTxt, offMax, bizRate, sqPrice, sqCheck, sqText, sqSize, sqOf, lineAmt, STATES, CITIES, stateOfPin, cityOf, homeMethods, shipFee, isGuj, AREAS, areaOfPin, areaFee, areaNames, FRAMES, SITE, CONTENT, SHIP, PAY, BILL, STUDENT, WELCOME, studentWhy, studentItem, CATS, hr, V, LIM, FILE_EXT, BRAND, INV_CSS, THERM_CSS, thermal, invoice, words, PR, FIN, P, DELIVERY, GST, OFFERS, ZONE, HOURS, STUDIO, URGENT, unit, product, totals, inZone, studioKm, urgentWhy, eta, STEPS };
/* live settings from the admin panel: the server calls this, and the website gets them from /conf.js */
CAT.configure = c => {
  if (!c || typeof c !== 'object') return;
  if (c.PR) PR = c.PR; if (Array.isArray(c.FIN) && c.FIN.length === 3) FIN = c.FIN; if (Array.isArray(c.P)) P = c.P;
  if (c.DELIVERY != null) DELIVERY = +c.DELIVERY; if (c.GST != null) GST = +c.GST; if (Array.isArray(c.OFFERS)) OFFERS = c.OFFERS;
  if (Array.isArray(c.AREAS)) AREAS = c.AREAS; if (c.ZONE) ZONE = Object.assign({}, ZONE, c.ZONE); if (c.HOURS) HOURS = Object.assign({}, HOURS, c.HOURS);
  if (c.STUDIO) STUDIO = Object.assign({}, STUDIO, c.STUDIO); if (c.URGENT) URGENT = Object.assign({}, URGENT, c.URGENT);
  if (c.BRAND) BRAND = Object.assign({}, BRAND, c.BRAND); if (c.SITE) SITE = Object.assign({}, SITE, c.SITE);
  if (c.CONTENT) CONTENT = c.CONTENT; if (c.SHIP) SHIP = Object.assign({}, SHIP, c.SHIP); if (c.PAY) PAY = Object.assign({}, PAY, c.PAY); if (c.BILL) BILL = Object.assign({}, BILL, c.BILL); if (c.STUDENT) STUDENT = Object.assign({}, STUDENT, c.STUDENT); if (c.WELCOME) WELCOME = Object.assign({}, WELCOME, c.WELCOME); if (Array.isArray(c.CATS)) CATS = c.CATS; if (Array.isArray(c.FRAMES)) FRAMES = c.FRAMES;
  if (c.LEGAL) CAT.LEGAL = c.LEGAL;
  Object.assign(CAT, { AREAS, FRAMES, PR, FIN, P, DELIVERY, GST, OFFERS, ZONE, HOURS, STUDIO, URGENT, BRAND, SITE, CONTENT, SHIP, PAY, BILL, STUDENT, WELCOME, CATS });
};
if (root && root.MPCONF) CAT.configure(root.MPCONF);
if (typeof module !== 'undefined' && module.exports) module.exports = CAT; else root.MPCAT = CAT;
})(this);
