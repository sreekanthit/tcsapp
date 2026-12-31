# 1.26.0 (31 Dec 2026): AI phone call in Sales Agents

Update the same way as 1.24.0 below. No new packages, no database change.

1. Sales Agents has "AI call to customer". It needs only the name and an Indian mobile number. The AI
   asks for the rest and offers free visit times. The answers fill the empty fields of the form; what
   was typed by hand is kept, and what the customer did not say stays empty.
2. After fixing the time, the AI asks whether the designer should come to the home or the customer
   will visit the office. This applies to every AI call, and the place is saved with the appointment.
3. With a visit fixed on the call, the visit draft becomes a confirmation and the follow-up a reminder.
4. A test call runs in the browser and dials nobody. "Call now" appears only when live calls are set up,
   test mode is off and the customer's agreement is ticked. See `docs/AI-CALLING.md`, sections 3 to 6.
5. Fixed: in newer Chrome the test call screen closed with "This screen could not open" after the
   first answer. This was also so in AI Calling Leads. On a phone, the top bar no longer makes
   the page wider than the screen.

# 1.25.0 (31 Dec 2026): Automatic first message from the Lead Agent (optional)

Update the same way as 1.24.0 below. No new packages, no database change.

1. Sales Agents has a switch, "Send the first message automatically". It is off, and stays locked
   until the WhatsApp Business API is set up and test mode is off (see "Automatic first message" in
   `docs/AI-CALLING.md`).
2. When on, the Lead Agent sends one approved template to the customer. It asks first for the number
   and for a tick that the customer agreed, saves the lead with that consent, never writes to someone
   who opted out, and never sends the same customer a second one within 24 hours.
3. The visit invitation and the follow-up stay drafts. "Open in WhatsApp" works as before.

# 1.24.1 (31 Dec 2026): Open a Sales Agents draft in WhatsApp

Update the same way as 1.24.0 below. No new packages, no database change.

1. Every draft has an "Open in WhatsApp" button: it opens the customer's chat (a `wa.me` link) with
   the text filled in, after any edits. The person presses send there. Nothing is sent by the app.
2. Indian numbers work with or without +91, 91 or 0. Without a full number the button is off, and
   the number can be typed above the drafts.

# Fix (31 Dec 2026): first sign-in on a new computer

`npm --prefix server run db:seed` stopped with `unrecognized configuration parameter "app.company_id"`
on a new database, so no first administrator was made and every sign-in said "Incorrect email or
password". It works again. To set your own password afterwards:
`npm --prefix server run reset-password`. Neither command removes any data.

# 1.24.0 (30 Dec 2026): Sales Agents

## How to update

1. Close the app and any terminal running it.
2. Start Docker Desktop and wait until it says it is running, then in the project folder run
   `docker compose up -d`.
3. In the project folder: `git pull`, then `npm run build`. No new packages, no database change.
4. Open the app with `npm start` and go to http://localhost:4000.

## What changed

1. New Sales Agents screen (`/sales-agents`, in the Work menu). Enter customer name, phone
   (optional), flat size, budget and requirement, then press Start Sales Agents.
2. Lead, Follow-up, Quotation, Visit and Closing agents work one after the other. Each card shows
   Idle, Working (with the step) or Done, and its last task.
3. Result: WhatsApp first message, office or site visit invitation, follow-up message for tomorrow,
   next step date, and a short quotation note without a price.
4. A missing or unclear name, size, budget or requirement is asked for; the agents do not start.
5. A 3D office (`src/three/office`) shows the agents at work: five people at white desks with
   computers, mobiles and papers, seen from above. Two big wall screens show each agent's status
   and the draft being written. "Skip to the
   drafts" ends it early. A device without 3D shows only the cards. With "reduce motion" on, the
   camera stays still. The people are Microsoft Rocketbox models (MIT licence, about 3 MB,
   `public/models/office-team`), so nothing is loaded from the internet.
6. Nothing is sent and nothing is saved on the lead. Drafts can be edited and copied. The rules run
   in the browser: no AI key is used.

# 1.23.0 (23 Dec 2026): Room size, L from either side, dark studio and Draw a unit

## How to update

1. Close the app and any terminal running it.
2. Start Docker Desktop and wait until it says it is running, then in the project folder run
   `docker compose up -d`.
3. In the project folder: `git pull`, then `npm install`, then
   `npm --prefix server run prepare-db`, then `npm run build`.
4. Open the app with `npm start` and go to http://localhost:4000. No new database change.

## What changed

1. Room size (length x width) on the kitchen's first step, now called Room. The room is drawn to
   that size and walls A, B and C are filled to it. Runs longer than the room are warned about.
2. L and U kitchens can start from the left or the right corner (mirrored layout).
3. Dark studio 3D view with a floor grid (kitchen and wardrobe), switchable with the moon button.
4. Doors, windows, switchboards, gas and water points marked on the walls and drawn in 3D.
5. New top bar: + Add, Check (with a problem count), Export. Views moved to the bottom; a status
   line shows the picked box.
6. Check: boxes over doors, windows and switchboards (with a Fix that moves the run along), sink
   to water and hob to gas distances, missing sink or hob, sink next to hob.
7. Cutting list: every board per unit (sides, bottom, top or rails, back, shelves, shutters,
   drawer fronts), 8' x 4' sheet count and diagrams per board and thickness, edge band, drawer
   channels, glass doors, skirting. PDF and CSV.
8. Export package PDF: cover with the 3D view, front views, check list, cutting list.
9. Draw a unit (`/draw-unit`, also in + Add and in the Designs menu): front editor where the pen
   draws shelves and dividers, fronts (door left or right, two doors, drawer, flap, open), hanging
   rod, 3D preview with doors open, checks, save on this device, add to quotation.
10. Draw a unit exports an A3 drawing sheet PDF, a DXF (layers CARCASS, FRONTS, DIMS, HIDDEN,
    TEXT) and a cutting list. Boards bigger than one sheet are cut in pieces and joined.
11. Fixed: a counter in a run going right to left was drawn the wrong way.

# 1.22.0 (22 Dec 2026): Layout from Quote reads real plans and quotations

## How to update

1. Close the app and any terminal running it. In Task Manager end any "Node.js JavaScript
   Runtime" tasks (or restart the PC).
2. Start Docker Desktop and wait until it says it is running, then in the project folder run
   `docker compose up -d`.
3. In the project folder: `git pull`, then `npm install` (new: the free text reader for plans),
   then `npm --prefix server run prepare-db`, then `npm run build`.
4. Open the app with `npm start`. No new database change in this version.

## What changed

1. Plans with no text inside (scanned PDF, phone photo) are read with Tesseract, a free text reader
   that runs inside the app. Its files are copied to `public/ocr` by `scripts/copy-ocr.mjs` when
   the app is built.
2. Room sizes under the room names win over the traced outline. An outline that holds another
   room's name is dropped. Cut sizes like `530x2440` and `5 0"x4'0"` are repaired, and a missed
   size gets a second, closer read.
3. Column quotations (S.No / Particulars / Description / Area) are read by column.
4. "East wall" style items follow the compass; north is the top of the plan unless set.
5. A room with no door marked is still drawn, with an assumed door and a note; puja areas open.
6. Drawing Room and Dining Area share one Drawing/Dining plan room; Washrooms map to a toilet.
7. Two kitchen lines (East and South) meet at the corner as an L.

# 1.21.1 (22 Dec 2026): 2D layout button on quotations

The Quotations page has a **2D layout** button next to Quick quote, and every saved quotation has
a **2D layout** button at the top. It opens Layout from Quote with that quotation's items filled
in; upload the floor plan there to get the room drawings. Update the same way as 1.21.0.

# 1.21.0 (22 Dec 2026): layout from a quotation, neater menu and Design Agent tabs

## How to update

1. Close the app and any terminal running it. In Task Manager end any "Node.js JavaScript
   Runtime" tasks (or restart the PC).
2. Check that Docker Desktop (or PostgreSQL) is running.
3. In the project folder: `git pull`, then `npm --prefix server run prepare-db`, then
   `npm run build`.
4. Open the app. No new database change in this version.

## What changed

1. **Layout from Quote** (left menu, under Designs): upload the customer's floor plan and the
   quotation, or pick a saved floor plan and one of your quotations.
   - The plan: a PDF plan gives the room names, sizes (from sizes like 12'0" x 11'0" printed on
     it), doors and windows. A scanned picture is read only if an AI model is set up on the
     server; otherwise type the rooms and sizes in the table.
   - The quotation: picked quotations are used as they are; a quotation PDF is read line by line
     (your app's quotation PDFs with Width / Depth / Height in mm work). Check and correct the
     items in the table.
   - Each quotation room is matched to a plan room (Master Bedroom to M. Bed Room and so on); you
     can change any match.
   - Every room is drawn to scale with its units, door swing, windows, sizes along each wall and
     walking space. Kitchen runs go on one wall or turn the corner.
   - Items that do not fit are listed with the reason. Ceilings, lofts, wall cabinets, labour and
     similar lines are listed as not drawn.
2. **Menu:** grouped under Work (Dashboard, Leads, Customers, Projects), Designs (Design Agent,
   Layout from Quote, Design Studio, Floor Plans, Kitchen and Wardrobe Designers) and Money
   (Quotations, Payments, Reports). Code Generator, Settings and the other less used screens are
   under More. Nothing was removed.
3. **Design Agent:** results in tabs (2D Layout, Units, Materials, 3D Prompt, Client Summary),
   one main button in each.
4. **Look:** bigger page headings and section titles, more space between sections.

# 1.20.2 (22 Dec 2026): no more EPERM on the Prisma engine file during updates

The "EPERM: operation not permitted, rename ... query_engine-windows.dll.node" error came from
rebuilding the database client while a server was still running (for example `npm start` open in
another terminal, or the desktop app's server). Windows will not replace a file that is in use,
but it lets it be renamed, so `prepare-db` now moves the old engine file aside first and writes
the new one in its place. If the rebuild still fails, the old file is put back so the server can
start.

## How to update

1. Close the app and every terminal running the app. In Task Manager end any "Node.js JavaScript
   Runtime" tasks (or restart the PC).
2. Check that Docker Desktop (or PostgreSQL) is running.
3. In the project folder: `git pull`, then `npm --prefix server run prepare-db`, then
   `npm run build`.
4. Open the app.

# 1.20.1 (22 Dec 2026): Design Agent easier to find

Design Agent now has its own item in the left menu (under Customers) and a **Design Agent**
button on the dashboard. Update the same way as 1.20.0 below (including `prepare-db` if you
have not updated to 1.20.0 yet).

# 1.20.0 (22 Dec 2026): Design Agent

## How to update

1. Close the app, and end any "Node.js JavaScript Runtime" tasks in Task Manager.
2. Check that Docker Desktop (or PostgreSQL) is running.
3. In the project folder:
   - `git pull`
   - `npm --prefix server run prepare-db` (adds the table for saved designs)
   - `npm run build`
4. Open the app.

## What changed

1. **Design Agent** (Designs > Design Agent): enter the client and project name, room type
   (kitchen, hall, bedrooms, pooja, TV unit wall, wardrobe, dining, study), length and width in
   feet, ceiling height if known, door wall, position and width, windows, style, colours, budget
   (budget, medium, premium) and special needs (extra storage, pooja space, study table, vastu).
2. **It asks instead of guessing:** anything missing shows as a question with quick answers. A
   room too small for what was asked gives a question with smaller options.
3. **2D layout:** a top view to scale with walls, door swing, windows, every unit with its size,
   a chain of sizes along each wall, the overall size, sink and hob on kitchen counters, wall
   cabinets, and the walking space in front of the main units. Download it as a picture.
4. **Warnings:** a unit that does not fit, blocks the door, covers a window or leaves too little
   walking space is listed, with a one-tap fix when there is a size that fits.
5. **Unit list:** size (L x W x H), where it stands, material and finish. Change any unit's size
   and the plan is drawn again.
6. **Materials list:** plywood, laminates, edge band, hardware, countertop, false ceiling items,
   with quantities. **Make quotation** opens a new quotation with the quotation lines, the
   materials or both, and the rates left blank.
7. **3D render prompt:** room size, style, colours, units, camera and lighting, ready to copy
   into an image tool. The app makes no image itself, so nothing is charged.
8. **Client summary:** 4 to 5 lines in English and in Tenglish, no price, to copy into WhatsApp.
9. **Saved designs:** each design is saved under the client and project name (per company).
10. **Desktop app:** when the server cannot start, the app now shows the last lines from the
    server and keeps a full log (`server.log` in %APPDATA%\The Cubik Spaces Designer), instead of
    staying on the start screen. If you installed the desktop app with its installer, run
    `npm run desktop:build` and install it again to get this.

# 1.19.0 (22 Dec 2026): space left on the wall, and a warning when a box does not fit

## How to update

Close the app, `git pull`, `npm run build`, open the app. No database step.

## What changed

1. **Kitchen, Add a unit:** a line shows the space left on the wall and row you are working on
   (green), or that the wall is full or too long (red). A unit wider than the space shows "too
   wide"; tapping it shows a warning with the space left and does not add it.
2. **Fit chip:** next to the widths, "Fit" picks exactly the space that is left.
3. **Selected box:** shows the space left and how wide it can grow. When the wall is too long it
   says by how much, with a button to make this box the size that fits.
4. **Wall strip:** free space and "too long" now follow the mm or feet-and-inches setting.
5. **Wardrobe:** the space left on the back wall is shown under "Add a box". A new box that is too
   wide asks you to reduce the size, with a button for the width that fits. The back wall now keeps
   its width once you add or widen boxes, and a box can only be made as wide as fits.
6. **Exact mm sizes:** widths typed in mm (or picked from the mm chips) are no longer rounded to
   half an inch.

# 1.18.3 (22 Dec 2026): overhead units next to a tall unit

Overhead units no longer go inside a tall unit. They now start right after it, in the 3D view,
the front drawing and the size lines. The overhead strip in Units shows the tall unit's place as
"Tall", and the free space left counts it. A loft can still sit on top of the tall unit. Designs
that kept an "Empty" overhead box over the tall unit stay as they were.

To update: close the app, `git pull`, `npm run build`, open the app.

# 1.18.2 (22 Dec 2026): sign-in fix after the company update

"Something went wrong on the server" at sign-in came from a step missing in the 1.17.0 update
steps: the server's database client was not rebuilt, so the server could not read the new
company tables. This version fixes it once you run the steps below, and makes later updates do
the database steps by themselves.

## How to update (once)

1. Check that Docker Desktop (or PostgreSQL) is running.
2. Close the desktop app.
3. In the project folder:
   - `git pull`
   - `npm --prefix server run db:deploy`
   - `npm --prefix server run db:generate`
   - `npm run build`
4. Open the app and sign in.

## What changed

1. Each time the server starts it now applies new database changes and rebuilds the database
   client when needed, so an update is only `git pull` and `npm run build`.
2. A missing database step now shows a clear message with the command to run, instead of
   "Something went wrong on the server".
3. Sign-in: capital letters and spaces around the email no longer matter, and only wrong tries count
   towards the 10 tries in 15 minutes limit.
4. The app no longer drops to demo mode when the database is slow to answer at start.
5. `npm --prefix server run reset-password` also applies the database steps first and shows which
   database it changes.

# 1.18.1 (22 Dec 2026): set a new password from the computer

If the sign-in page says "Incorrect email or password", you can set a new password on the
computer that runs the app. It lists the accounts, so you also see which email to sign in with.

1. In the project folder: `git pull`
2. `npm --prefix server run reset-password`
3. Type the email, then the new password twice. The password shows as stars and stays in your
   own database.
4. Open the app and sign in with that email and the new password.

The app asks everyone to sign in again after an update, because it clears what it saved from the
older version. No database step is needed for this update.

# What's new: kitchen drawings with sizes (1.18.0, 22 Dec 2026)

## How to update

1. Close the desktop app.
2. In the project folder: `git pull`, then `npm run build`. No database step this time.
3. Open the app (or restart the server if you run it on its own, so it accepts the new door options).

Saved kitchens open as before.

## What changed

1. **Drawing view** in the kitchen designer (next to 3D, Front, Side, Close and Top): the front of each
   wall to scale, as a furniture CAD program draws it. Doors with hinge marks, drawers, glass doors
   with shelves, the dish rack, appliances (fridge, cooking range, dishwasher, washing machine,
   chimney) and the counter with its front edge. A title block names the company, project, wall,
   shutter and carcass boards, counter and handles. Download one wall as a PNG, or every wall as an
   A3 PDF.
2. **Size lines like the reel**: blue lines with arrow ends, one under each overhead box and one over
   each base box, a standing line for the fridge height and a line under the fridge for its width,
   and the heights of split doors and loft boxes written inside. The drawing also has a chain of
   heights on the right and the full wall length at the bottom. In 3D, the ruler button shows the
   same lines, now also in Customer presentation with the doors open.
3. **mm or feet and inches**: a switch in the drawing and next to the ruler in 3D. In any size box
   you can type 700 mm, 70 cm or 2' 3". Millimetre sizes are kept exactly, so 700 shows as 700.
4. **New units and options**: cooking range (freestanding stove with oven), overhead glass doors with
   a dish drainer rack, doors in two rows (upper and lower), and the hinge side for a single door.
5. **Fridge column**: a fridge space now goes up to the overhead box above it, and its height is
   shown.
6. **Worktops**: oak and walnut laminate worktops.
7. **Ready layout "Straight 4170 mm (CAD style)"**: the kitchen from the reel, in mm. Base 700, 600,
   cooker 600, 810, 810 and a 650 fridge column; glass and dish rack above, a two-row door unit, a
   short box over the cooker and a two-row box over the fridge.

# What's new: the app as a service for other interior companies (1.17.0, 18 Dec 2026)

## How to update

1. Close the desktop app.
2. In the project folder: `git pull`, then `npm --prefix server run db:deploy`, then `npm run build`.
   The database step is needed this time. It adds the companies, plans and plan bills tables and
   marks all your existing leads, customers, quotations, projects and users as The Cubik Spaces.
3. Open the app (or restart the server if you run it on its own).

Nothing changes for The Cubik Spaces: same logins, same data, same logo and colours. Everyone who
was an admin before is now also a super admin, who can see and manage the other companies.

## What changed

1. **Company sign up**: on the server version the sign in page has "Create a company account". A new
   company gives its name, city, phone and its first administrator, and starts a 14 day free trial.
2. **Each company's data is kept apart**: leads, customers, design codes, quotations, projects,
   payments, team chat, calls and settings belong to one company only. The material catalogue is
   shared and only The Cubik Spaces can change it; each company sets its own rates in Price
   Management.
3. **Company Profile** (Settings): logo, name, tagline, contact details and colours. The logo and
   colours show in the menu, on buttons and on quotation PDFs. Quotation numbers start again at 1
   for each company.
4. **Team members**: an admin adds designers and other admins, changes roles and can stop someone
   signing in. Each plan has a limit on team members.
5. **Subscription**: the current plan, days left, team and lead usage, plan bills, and the plans to
   choose from, monthly or yearly with two months free. A banner shows when a trial is ending or has
   ended. When a trial ends, the company can still open everything but cannot add or change data
   until it picks a plan. There are 5 extra days after a paid plan runs out.
6. **Super Admin** (for The Cubik Spaces): every company with its plan, trial days left, team, leads
   and quotations. You can add trial days, change a company's plan, pause or restart a company, keep
   notes, and edit the plans and prices.
7. **Getting started card** on a new company's dashboard: logo and colours, rates, a team member, the
   first lead and the first quotation.
8. **Messages to customers** use each company's own name.

## Choices made for you (all can be changed later)

- Free trial of 14 days, with 5 team members and 100 leads.
- Starter Rs. 1,999 a month (3 team members, 300 leads), Professional Rs. 4,999 (10 team members),
  Enterprise Rs. 9,999 (no limit). Yearly price is ten months. GST 18% is added. Edit them in
  Super Admin, Plans and prices.
- Payments are in test mode only. Choosing a plan switches it on and saves a test bill (numbers like
  CS-SUB-2026-0001), but no card is asked for and no money is taken. A real payment gateway can be
  added later with your own keys.
- Calls, WhatsApp and emails stay in test mode for every company except The Cubik Spaces, so other
  companies cannot send anything to customers from your numbers.
- A paused company cannot sign in.

# What's new: premium quotation module (1.16.0, 16 Dec 2026)

## How to update

1. Close the desktop app.
2. In the project folder: `git pull`, then `npm --prefix server run db:deploy` (this release adds
   quotation fields and two new tables), then `npm run build`.
3. Open the app (or restart the server if you run it on its own).

Existing quotations are kept with their numbers, versions and PDFs. Their status names change:
Shared becomes Sent, Accepted becomes Approved, and an editable revision becomes Draft.

## What changed

1. **Quotations dashboard**: summary cards (Total, Draft, Sent, Approved, Rejected), a six month chart
   of value quoted and approved, recent quotations, quotations waiting for the customer, recently
   approved, and upcoming follow-ups.
2. **Five step builder** with a progress bar: Customer (pick a lead or customer, or type a new one;
   the mobile number is checked), Project type (Full Home, Kitchen, Wardrobe, Custom, plus BHK and an
   optional template), Rooms and items (add, rename and remove rooms; each item has name,
   description, L, W, H, quantity, unit SFT, RFT, NOS or LS, rate and amount; SFT and RFT work the
   quantity out from the sizes; Enter in a rate adds the next item), Pricing (discount in rupees or
   percent, GST plus or included, the full working shown, and More settings for labour, installation,
   transport, validity, payment stages, inclusions and exclusions), and Preview and share.
3. **Live preview** on the right on a computer and as a Preview tab on a phone. Drafts save a second
   after you stop typing, and the app warns before you leave with unsaved changes.
4. **No design code needed**: a quotation can be typed in for any customer. The lead is found by
   mobile number or made for you. Starting from a design code still works, and a lead's Quotation
   stage has a "New quotation without a code" button.
5. **Templates and reusable items**: built in 2BHK, 3BHK, 4BHK, Villa, Kitchen Only, Wardrobe Only and
   Custom templates hold rooms and items only, never prices. Copy one to make your own. Save any row
   as a reusable item; changing its rate later never changes a saved quotation.
6. **Quick quote**: customer, a few lines, discount and GST in one window. It saves as a draft.
7. **Optional extras**: material, finish and hardware per item; a material details section; Basic,
   Premium and Luxury options with a comparison.
8. **Statuses**: Draft, Sent, Viewed, In negotiation, Approved, Rejected, and Expired (worked out when
   the valid until date has passed). Only a draft can be edited. Sent and approved versions stay as
   they are; Create revision makes a new draft version and keeps the history.
9. **All quotations**: instant search by customer, mobile, number or project, filters for status,
   project type and dates, and View, Edit, Duplicate, Download PDF, Share, Create revision and Delete
   (with a confirmation; approved quotations cannot be deleted, and deleted ones stay in the database).
10. **Follow-ups**: customer, mobile, amount, sent date, last and next follow-up and status, with Call,
    WhatsApp, Download PDF and Followed up (with a note, their answer and the next date). Call and
    WhatsApp open on your device only when you press them; the app never sends or calls by itself.
11. **Premium PDF**: white page, charcoal text and warm beige lines, logo and company details, customer
    and project box, room-wise tables, totals with the amount in words, payment schedule, inclusions,
    exclusions, delivery, terms, signature and customer acceptance lines, and page numbers.
12. **Menu**: Dashboard, Leads (All Leads, Consultations, Site Visits, Follow Ups), Customers, Designs
    (Design Studio, Code Generator, Floor Plans, Kitchen and Wardrobe designers), Quotations, Projects,
    Payments, Reports, Settings, and More tools. The arrow at the bottom makes it a narrow icon bar,
    and the app remembers your choice.
13. The detailed table editor from earlier versions is still there as **Table view** on every quotation.

# Earlier: wardrobes on the floor plan, kitchen sections, backside storage (1.15.0, 15 Dec 2026)

## How to update

1. Close the desktop app.
2. In the project folder: `git pull`, then `npm run build`. There is no database step.
3. Open the app (or restart the server if you run it on its own).

## What changed

1. **Floor plan as the canvas**: uploading a PDF plan reads room names, sizes (feet-inches, metres or mm),
   WARDROBE and PANTRY marks, doors (D, MD) and windows (W, KW, V). Rooms, wardrobes, doors and windows are
   placed to scale. Found items are marked with a ? and the confidence until confirmed. The original drawing
   is kept as it is; what was read is stored separately with the plan.
2. **Find wardrobes** button: reads the plan again. Photos and scans need the AI model set up on the
   server (AI_LLM_PROVIDER with its key); without it, add wardrobes by hand.
3. **Edit on the plan**: drag a wardrobe along its wall or onto another wall (it snaps to wall ends and
   other units), drag the round ends to resize, type the offset, width, depth, height and loft, rotate,
   flip, change type (hinged, sliding, open, walk-in), add storage units, doors and windows, remove with a
   confirmation, and undo or redo (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y).
4. **Checks**: past the wall, above the ceiling, overlapping another unit, covering a door or window,
   front walking space under 2 ft 6 in, door swings and corner clashes.
5. **Front view and 3D** of the selected wardrobe beside the plan. Clicking a unit in 3D selects it on
   the plan. "Design this wardrobe in detail" opens it in the Wardrobe Designer with the same sizes.
6. **Kitchen Designer**: Base, Overhead and Loft each have an on or off switch. New **Backside storage**
   block: pantry, utility, broom, full-height and wardrobe-style units, each with its own size, order,
   walking space and door direction, shown in 3D and checked for walking space and the ceiling.
7. **Design Studio kitchen**: base and middle switches, backside storage length and pantry count. The
   front view leaves out a section that is switched off. Still no prices in Design Studio.
8. **Quotations**: a kitchen comes in as separate lines (base, middle, loft, backside storage, pantry
   units) with rate 0, so each rate is filled in the quotation.

# Earlier:  doors open only in presentation, standard wardrobe and loft (1.14.2, 15 Dec 2026)

## How to update

1. Close the desktop app.
2. In the project folder: `git pull`, then `npm run build`. There is no database step.
3. Open the app (or restart the server if you run it on its own).

## What changed

1. **Kitchen Designer and Wardrobe Designer**: doors and drawers no longer open while you design or
   make a quote. The open buttons and click to open work only in **Customer presentation**, and
   everything closes again on **Back to editing**.
2. **Standard sizes**: the ceiling stays fixed at 9' 6". New wardrobes start at **7 ft** with a
   **2 ft loft** (9 ft in all), in the 3D designer, the floor plan and Design Studio. The kitchen
   loft is 2 ft. These change only when you change them, and saved designs keep their own sizes.
   The wardrobe height box now means the height without the loft.
3. **Design Studio, Wardrobe Design and Kitchen Design**: the drawing is now to scale inside the
   room, with the ceiling line, a separate loft, plinth, wood grain and shine on shutters. The
   kitchen shows the loft, overhead row, tiles, counter, sink, hob and chimney at real heights.
   The quotation description includes the loft size.

# Earlier: overhead cabinets, loft and extra boxes in site measurements (1.14.1, 15 Dec 2026)

## How to update

1. Close the desktop app.
2. In the project folder: `git pull`, then `npm --prefix server run db:deploy` (adds one column
   for the new box sizes), then `npm run build`.
3. Open the app (or restart the server if you run it on its own).

If `db:deploy` says a file is in use ("EPERM"), close the app and any open terminal running the
server, then run it again.

## What changed

1. **Site Visits, Room-by-room measurements**: a kitchen now has its own **Overhead cabinets** and
   **Loft** columns, each with length, height, depth and notes. Bedrooms and wardrobes have a
   **Loft** column.
2. **Add extra box**: in kitchens, bedrooms and wardrobes, this button adds another column with
   its own name, width, height, depth and notes. Add as many as needed, and remove one with the
   cross.
3. In **Design Studio**, the "From site visit" size list also shows these boxes, so a loft or
   overhead size can be used for the design in one click.

# Earlier: leads table, wardrobe configurator and pricing quotation (1.14.0, 15 Dec 2026)

## How to update

1. Close the desktop app.
2. In the project folder: `git pull`, then `npm run build`. There is no database step.
3. Open the app (or restart the server if you run it on its own).

If you have not done the 1.13.0 steps below yet, do those instead.

## What changed

1. **Leads** opens as a table, like the picture: leads count and leads value at the top, a Lead
   Status filter and other filters, a coloured status you can change in each row, follow-up date
   with a red mark when it is due, masked phone numbers, and call and WhatsApp buttons. Tick rows
   to assign them together. The old split view is the button next to the filter.
2. **Design Studio** is now a configurator: the design in the middle, with Internal
   Configuration (shelves, hanging rods, drawers, shoe rack, wire baskets, pants pull-out, loft,
   lights, corner), Dimensions (with mm, inch and feet) and Doors (number, type, layout, profile
   colour, filling) cards joined to it by lines. Undo, redo, turn, zoom, print and share are along
   the bottom. Where the picture shows a price, the app shows **Add to Design**, because prices
   stay out of design.
3. **Quotations**: an open quotation is shown full width as a Pricing Quotation document with a
   toolbar (revise, undo, redo, add, move, delete, hide and restore columns, details, discount,
   PDF, CSV, Excel). Each item shows its reference (K1, W1…), a picture, dimensions, finishes,
   accessories, quantity, price, category and unit price. Click a row to edit it. The PDF has the
   same layout, in landscape.

# Earlier: no prices in the design tools (1.13.1, 15 Dec 2026)

## How to update

`git pull`, then `npm run build`. If you have not done the 1.13.0 steps below yet, do those
instead (they include the database step).

## What changed

1. The older kitchen, wardrobe and floor plan tools (under More tools) no longer show the
   estimated amount, the price breakdown or the **Generate quotation** button, in the editor or
   in the customer presentation. Prices are made in **Quotations**, from the design code.
2. An admin can show them again: **Settings**, then **Prices in the older design tools**. This is
   saved on that computer.

# Earlier: customer journey as per the specification (1.13.0, 15 Dec 2026)

## How to update

1. Close the desktop app, and end any Node.js tasks in Task Manager.
2. In the project folder:
   - `git pull`
   - `npm install`
   - `npm --prefix server install`
   - `npm --prefix server run db:deploy` (adds the journey tables and gives old leads a lead ID)
   - `npm run build`
3. Open the app.

If `db:deploy` or `prisma generate` says a file is in use ("EPERM" or "operation not
permitted"), close the app and any black server window, end the Node.js tasks, and run it again.

## What changed

1. **Side menu in journey order:** Dashboard, Leads, Consultations, Site Visits, Design Studio,
   Code Generator, Quotations, Follow Ups, Projects, Clients, Reports, Settings. The older tools
   are under **More tools** at the bottom.
2. **Lead Management** (Leads): lead sources with counts, tabs, search and the lead list on the
   left; the chosen lead's journey on the right, with stage pills 1 to 7.
3. **Design Studio** (Office Discussion): pick a space, see the drawing or a render, set type,
   size from the site measurement, material, finish and accessories, notes, and design versions.
   No prices.
4. **Code Generator:** a checklist, then one press makes a permanent code like CUB-2026-000123.
5. **Quotations:** built separately from a code, with versions, terms, milestones and a PDF.
6. **Follow Ups:** overdue, today and upcoming, activity history, won and lost (with a reason).
7. **Top bar:** search, + Create, alerts, help and your name. The Dashboard opens on Lead Journey.
8. Full notes: `docs/CUSTOMER-JOURNEY.md`.

# Earlier: Sales first in the menu (1.12.2, 14 Dec 2026)

## How to update

1. Close the desktop app.
2. In the project folder: `git pull`, then `npm run build`, then open the app.

No database step, and no new installer needed if you already installed 1.12.1's
`The Cubik Spaces Designer Setup 1.1.0.exe`.

## What changed

1. **Side menu order:** Dashboard, then **Sales** (Customers, Leads & Follow-ups, Calls,
   Offers, My Projects, Full House Quote, Quotations, Billing), then **Design** (Floor Plans,
   Kitchen, Wardrobe, TV, Puja, Crockery, Utility), then Operations and Setup.
2. **Dashboard tabs:** Sales, Design studio, Payments, Site projects, Procurement, Attendance,
   Communication.

# Earlier: no more blank screens (1.12.1, 14 Dec 2026)

## How to update

1. Close the desktop app completely, and close any black server window it left open.
2. In the project folder: `git pull`, then `npm run build`.
3. If you use the installed desktop program (the Setup .exe), make the new installer once and
   run it: `npm run desktop:build`, then run
   `desktop\release\The Cubik Spaces Designer Setup 1.1.0.exe`.
   If you start it with `npm run desktop`, nothing extra is needed.

## If the desktop app still shows a blank screen

1. Close the app.
2. Press Windows + R, type `%APPDATA%\The Cubik Spaces Designer` and press Enter.
3. Delete that whole folder (or everything inside it), then open the app again.

This only removes the app window's saved copies, sign-in and last tab. Customers, quotes and
all other data are in the database and are not touched. You will need to sign in again.

## Keys in the desktop app

- **F5** or **Ctrl+R**: reload without old copies.
- **Ctrl+Shift+R**: clear everything the window saved and load again (same as deleting the folder).
- **F12**: developer tools. The **Console** tab shows the error in red.
- **Ctrl+Shift+L**: opens `screen-errors.log`, a list of errors the window met.

## What changed

1. **No more blank screens.** A screen that fails now shows a card with the error text and
   **Reload**, **Go to Dashboard**, **Show details** and **Copy error**. The side menu stays.
   If it happens, press Copy error and send us the text.
2. **After a rebuild** while the app was open, the app reloads once by itself to load the new
   version. Before, the old screen files were gone and the whole window went blank.
3. **Desktop app** clears its browser cache and offline copies on every start, and its saved
   screen settings whenever the version changes. It always loads the designer from the server.
4. The server answers a missing screen file with a plain "not found" instead of the main page.

# Earlier: Dashboard in separate tabs (14 Dec 2026)

## How to update

Close the desktop app, then in the project folder:

1. `git pull`
2. `npm run build`, then open the app. The What's new icon at the top right shows **1.12.0**.

No database step. If you skipped 1.10.0, also run `npm --prefix server install` and
`npm --prefix server run db:deploy` before step 2.

## What changed

1. **Dashboard tabs**: Sales, Payments, Site projects, Procurement, Attendance, Communication
   and Design studio. Each tab shows only that area's summary cards and one table, with a
   button that opens the full page. The Dashboard remembers the last tab you used.
2. **What's new** is no longer in the side menu and no longer pops up by itself. It is a small
   icon at the top right of every page; a red dot means there is an update to read, and a
   click opens a small list of the changes.

# What's new: Team chat with WhatsApp inbox, live attendance (14 Dec 2026)

## How to update

No new database step this time (the tables came in 1.10.0). Close the desktop app, then in
the project folder:

1. `git pull`
2. `npm run build`, then open the app. The menu shows **Version 1.11.0**.

If you skipped 1.10.0, also run `npm --prefix server install` and
`npm --prefix server run db:deploy` before step 2.

## What changed

1. **Team chat** (Operations menu): a list of all site projects with the last message and
   unread count, search and a stage filter. Each project has its own chat with @mentions.
2. **WhatsApp tab** in Team chat: messages to and from leads (from the WhatsApp number set in
   AI Calling Setup), newest first. To reply, open the lead and use its WhatsApp button, so
   consent and test mode are checked.
3. **Attendance** (Operations menu): My day card to check in with place and note, add visits
   and check out. Today's team with Total, Present, Absent, On leave and Work from home,
   filters, a score ring for each person (days present this month, leave days left out), last location,
   check in and out times, visits and worked hours with overtime or short time. Admins correct
   a day with the pencil. Updates every minute; pick any date.

# What's new: Payments dashboard, site projects and procurement (14 Dec 2026)

## How to update

This update adds new database tables, so run one extra command. Close the desktop app and any
server window, then in the project folder:

1. `git pull`
2. `npm --prefix server install` (makes the database code for the new tables)
3. `npm --prefix server run db:deploy` (adds the tables: vendors, purchase orders, expenses,
   milestones, team chat, attendance)
4. `npm run build`, then open the app. The menu shows **Version 1.10.0**.

## What changed

1. **Payments** (Operations menu): one row per client order from Billing & Invoices with
   project value, funds received, total receivables (instalments due by today), receivable
   dues, estimated expenses (purchase orders + site expenses), paid out, total payables,
   payables due, cash and expected P&L. Download as CSV. Tabs: Receivables, Payables (pay a
   vendor or mark an expense paid), TDS deductions by vendor, Approvals (admin approves or
   rejects purchase requests).
2. **Site projects**: every confirmed order is a site project. Summary with the money strip,
   planned vs actual progress, milestones (a standard interior plan in one click), cash flow
   chart, procurement summary, site updates, documents and team chat with @mentions. Tabs for
   Plan, Procurement, Expenses, Documents and Team chat. Stage, owner, start and handover
   dates are set with the pencil.
3. **Procurement**: Requests, Orders (cards for total, accepted, late and payment status;
   order state can be changed in the table), Deliveries, Inventory (items received from
   delivered orders) and Vendors. Order numbers look like TCS-PO-2026-0001.
4. Team chat with a WhatsApp inbox, and live attendance, came in 1.11.0 (above).

# Earlier: updates show at once, smaller What's new note (14 Dec 2026)

## How to update

Close the desktop app (and any window running the server), then in the project folder:
`git pull`, `npm run build`, and open the app again. The menu at the bottom left shows
**Version 1.9.1** when the new version is running. No database change, no new packages.

## What changed

1. **Old screens after an update:** the server told the browser / desktop app to keep the
   app's main page for an hour, so an update could look like nothing changed. The main page
   is now never kept, and the desktop app clears its stored copy each time it opens.
2. **Desktop app builds by itself** when the code is newer than the last build (before, it
   only built when there was no build at all).
3. **F5 or Ctrl+R** reloads the desktop app.
4. **What's new** is a small note in the bottom right corner with "See all changes".

# Earlier: Leads insight dashboard (14 Dec 2026)

## How to update

No database change and no new packages. Close the app, take the new code, run `npm run build`
and start it again. Leads insight reads the leads from the server, so it shows in server mode
(the offline demo shows a short note instead).

## What changed

1. **Dashboard** now has two tabs: **Leads insight** (opens first) and **Design studio** (the
   earlier dashboard: start buttons, key numbers, designer shortcuts, recent projects).
2. **Cards:** Total leads, Converted, Avg conversion and Dormant leads (open leads with no
   contact for 30+ days).
3. **Teams:** Sales owner performance table. Sales owner = the lead's "Sales executive".
   Converted is split into **Fresh** (converted within 30 days of coming in) and **Nurtured**.
   Lost = not interested, Junk = do not call or opted out. **Dormant leads** tab lists who to
   call back, oldest first.
4. **Lead analytics and insights:** leads by stage (project number or project value; value is
   the latest quotation, else the middle of the budget range), sort by stage or highest first,
   and a lead source chart with % and counts. Filter by sales owner. **Export** saves a CSV.
5. **Time filter:** All time, Past 3 months, This month, or a date range.
6. **Goals:** monthly conversion goal per sales owner with progress (counts leads converted
   this month). Goals are saved in this browser / desktop app only.
7. New API: `GET /api/leads/insights?from&to&owner&by=converted`.

# Earlier: AI voice calling guide set up (14 Dec 2026)

## How to update

`npm --prefix server run db:deploy` adds the consent history table and one setting
("AI calls at the same time"). No new packages. Full notes: `docs/AI-CALLING.md` section 9.

## What changed

1. **New leads are called by themselves** when **Call new leads automatically** is on, even if
   **Automatic follow-up calls** is off (before, the first call waited for both switches).
   A lead whose call consent is added later by the team also gets its first call.
2. **AI calls at the same time** (AI Calling Setup, default 2), and a customer who is already on
   a call is never dialled again.
3. **Consent history** for every lead: the words agreed to, the source (website form, Facebook /
   Instagram form, AI call, team, WhatsApp STOP, email link), the time and who recorded it.
   Web forms can send `consentText`. **Customer asked to stop** in the lead history window
   stops everything and records why.
4. **Starting price off calls until approved:** the AI says ₹1,450 per sq.ft only when
   **Say the starting price on calls** is on in the knowledge base (off by default).
5. **Live calling today** on the Calls dashboard: due now, on a call, completed, not answered,
   stopped by checks, and visit requests (wanted a visit, no time booked yet).
6. `server/.env` also accepts the variable names from the guide.

# Earlier: Billing & Invoices – payment reminders, invoices, client agreement (14 Dec 2026)

## How to update

`npm --prefix server run db:deploy` adds four tables (billing orders, payment steps,
payments, agreements) and four reminder settings. No new packages. Optional: add
`WHATSAPP_BILLING_TEMPLATE` to `server/.env` (see `server/.env.example`). Full guide:
`docs/BILLING.md`.

## What changed

1. **Billing & Invoices page (Sales menu):** every client order with total, received,
   pending and the next payment; totals and overdue amount on top.
2. **Payment schedule per order:** filled from the quotation with 50 / 40 / 10, editable
   steps, amounts and due dates.
3. **Invoice raised automatically for every payment:** amount received, date, total,
   received to date and pending balance (e.g. ₹15 L total, ₹5 L paid → ₹10 L pending), sent
   to the client on WhatsApp and/or email in English, Telugu or Hindi; open or print it
   as PDF.
4. **Payment reminders** before the due date and while overdue, automatic (when test mode
   is off) or with one click; settings on AI Calling Setup.
5. **Client agreement draft** made from the order, quotation and knowledge base; edit it,
   share it with the client to read, and mark it signed once you both sign it.

Test mode keeps every message unsent, as before.

# Earlier: easier lights, simpler options, easy wardrobe moving, round 8 (14 Dec 2026)

## How to update

1. `npm install` (root version is now 1.8.0; no new packages)
2. `npm --prefix server install`
3. `npm --prefix server run db:deploy` (no new migration this round)
4. `npm run dev:all`

## What changed

1. **Lights: tap to add, tap again to take out.** Each light tile in "5. Lights" (kitchen
   and wardrobe) now works like a switch. A tick shows on the tiles that are in the room.
2. **Easier light changes.** "In this room" is now a short list: one line per light with
   how many, power, colour, wall and price. Tap a line to open it and change quantity,
   colour, power or wall; the bin removes it. A newly added light opens by itself.
3. **Simpler Boxes tab (wardrobe).** One card for the box you are working on, with four
   one-tap choices: Hanging, Shelves, Drawers + shelves, Hanging + drawers. Fine tune with
   shelves, drawers, rod and width. Arrows step to the next box. Add a box is one line.
   Room and ceiling is folded away with a one-line summary; tap it to open.
4. **Move bar under the wardrobe.** After the wardrobe is placed: «6" ‹1" ›1" »6" buttons,
   Left / Middle / Right corner buttons, and the gap to each wall. Keyboard ← → moves 1"
   (Shift moves 6"). The cursor turns into a hand over the wardrobe. Undo works.
5. **How to move card.** The first time a wardrobe is placed, a short card shows the ways to
   move it (drag, arrows, keyboard, corners, one box). "Don't show this again" hides it;
   the ? button on the Move bar brings it back.
6. **What's new after each update.** The first time someone opens the app after an update,
   a "What's new" window lists the changes. It is also in the sidebar ("What's new",
   with the version).

### Announcing your own future updates

Add an entry at the top of `RELEASES` in `src/features/app/whatsNew.ts` (new version,
date, title, items) and bump `version` in `package.json`. Everyone sees it once on their
next open.

# Earlier: AI follow-up calls and messages for customers (14 Dec 2026)

## How to update

Same steps as round 7 below. `npm --prefix server install` adds one package (`ws`) and
`npm --prefix server run db:deploy` adds four tables (leads, call logs, appointments, AI
calling settings, offers, site updates). Nothing existing changes. Full guide:
`docs/AI-CALLING.md`.

## What changed

1. **Follow up button on every customer** (phone icon on the Customers page). It opens the
   Follow-up window with three tabs: **AI call**, **Send message** (WhatsApp or email) and
   **Site update**.
2. **AI call in English, Telugu or Hindi.** The AI says it is The Cubik Spaces' AI assistant,
   asks before recording, then asks about the home (BHK, area, new or renovation, location),
   when they want to start, budget range (below 5 L, 5–10, 10–15, 15–20, above 20, not
   decided), services, explains the starting price of ₹1,450 per sq.ft and BWP 303 plywood,
   and books a design consultation in a free slot. It never promises a final quotation.
   Anything not in the knowledge base goes to "Let me connect you with our interior consultant".
3. **Customer details are saved automatically after every call:** requirement, budget,
   timeline, services, consent, appointment, a summary, the HOT / WARM / COLD score and the
   next follow-up. A customer who says stop is marked Do not call.
4. **Leads & Follow-ups page:** all leads with filters, history of every call and message,
   add or edit a lead with consent.
5. **Calls Dashboard:** total leads, calls attempted, connected, missed, qualified, hot,
   consultations booked, follow-ups pending, converted and conversion rate, with filters for
   date, language, source, status, budget and sales executive; recent calls with summary
   and transcript; upcoming consultations.
6. **AI Calling Setup (admin):** test mode, calling hours and days, retries, consultation
   slots, sales team for transfers, and the knowledge base the AI is allowed to use.
7. **Call summary to the customer:** after each call the customer gets a short summary of
   what was discussed (home, start time, budget, work, consultation time, starting price) on
   WhatsApp, or by email if they chose email. On the call the AI also asks, separately,
   whether they want offers and new designs.
8. **Site updates:** in the Follow-up window, write what happened on site today and save.
   The client gets it on WhatsApp or email at once (if they agreed to updates), and every
   update stays listed with whether its message went.
9. **Offers page (Sales menu):** write an offer in English, Telugu and Hindi, choose who
   gets it (for example only customers added since a date), see how many get it and who is
   left out and why, then send. Only customers who said yes to offers get one; never anyone
   who opted out or said not interested, and not more often than the gap set in AI Calling
   Setup. Every WhatsApp says "Reply STOP" and every email has an unsubscribe line.
10. **Email:** consent boxes for email updates and offers on every lead, and email sending
    through Resend or SendGrid once you add a key.
11. **Test mode is on by default.** Calls are practised in the browser (type or use the mic)
    and messages, site updates and offers are only saved, not sent. Real calls and messages
    need Exotel, Sarvam AI, WhatsApp templates, an email account and the others listed in
    `docs/AI-CALLING.md`.

---

# Earlier: move the wardrobe and boxes by dragging, fixed 9' 6" ceiling, empty room, round 7 (14 Dec 2026)

## How to update

1. Stop the app (Ctrl + C in the terminal).
2. Unzip into a fresh folder (or pull from GitHub) and copy your old `server\.env` into the new `server` folder.
3. Start the database first (Docker Desktop, then `docker compose up -d`).
4. Run these one by one:

```
npm install
npm --prefix server install
npm --prefix server run db:deploy
npm run dev:all
```

`db:deploy` adds one column so a wardrobe keeps its place in the room and its false
ceiling. No new packages. Your customers, projects, plans and quotations stay.

## What changed

1. **Empty room first.** A new wardrobe design opens on an empty room. Click any wardrobe
   in the room (or in Designs on the left) and it is placed in the middle of the back
   wall. Save, presentation and quotation turn on once a wardrobe is in the room.
   "Take the wardrobe out (empty room)" in Designs empties it again.
2. **Drag the wardrobe.** Hold the mouse on the wardrobe in the 3D view and move it: it
   slides along the back wall and snaps to the middle and to the side walls. The new
   "Room and position" card under Boxes has the back wall width, the gap from the left
   wall (and the right wall), and Left corner / Middle / Right corner buttons.
3. **Move one box.** Click a box to select it, then drag it in 3D to a new place. You can
   also drag a box sideways in the strip on the left, or use the Move left / Move right
   buttons. In the kitchen a box can be dragged along its wall or onto another wall when
   there is room there. Undo puts it back.
4. **Ceiling fixed at 9' 6".** The ceiling slider is gone. Turn on "False ceiling" and the
   room shows a ceiling 5" lower (9' 1"). Cove lights need a false ceiling, so it turns on
   by itself when a cove strip is added. Lofts that no longer fit are lowered for you.
   It is under Layout in the kitchen and under Boxes → Room and position in the wardrobe.

Screenshots are in `docs/screenshots/round-7`.

# Earlier: desktop app, logo, 15 W lights, door-only units and concealed handles, round 6 (14 Dec 2026)

## How to update

1. Stop the app (Ctrl + C in the terminal).
2. Unzip into a fresh folder and copy your old `server\.env` into the new `server` folder.
3. Start the database first (Docker Desktop, then `docker compose up -d`).
4. Run these one by one:

```
npm install
npm --prefix server install
npm --prefix server run db:deploy
npm run dev:all
```

`db:deploy` adds one column so a wardrobe keeps its handle size. No new packages for the
web app. Your customers, projects, plans and quotations stay.

## What changed

1. **Desktop app.** Two ways, see "Open it as a desktop app" below.
2. **Company logo, name and phone.** The gold TCS cube logo with "The Cubik Spaces,
   Interiors & Architecture" is on the sign-in page, the top bar, the customer
   presentation, the browser tab icon and the quotation PDF. The company phone
   +91-8074553374 is on the sign-in page, the presentation and the PDF header and footer.
   If you saved your own phone in Pricing → Company, that one is used.
3. **Lights are 15 W or less.** Every light has a Power choice (for example 6, 9, 12 or
   15 W for downlights; strips in W per metre). Defaults are lower (downlight 9 W, COB 5 W,
   panel 12 W, wall washer 7 W) and the 3D glow follows the watts. The quotation shows the
   watts, like "3 × 9 W downlight".
4. **Door only.** New "Door only" unit for bottom, overhead and loft: a shutter panel with no
   box behind it, to close a niche or finish a gap. Any door unit can be switched to door only
   in its panel. Chimney spaces get "Door over the chimney" (also a ready unit "Chimney + door").
   They are priced on a new line "Door-only shutters" (rate in Pricing → Modular kitchen rates,
   default ₹650/sq.ft), with laminate and hinges as usual.
5. **Concealed handles and handle sizes.** New handle style "Concealed": a flush metal pull set
   into the shutter, nothing sticks out. Bar, profile and concealed handles now have sizes:
   - Bar: 128 to 600 mm. Profile: 300 to 1200 mm or full height. Concealed: 150 to 450 mm.
   - Works for wardrobes and kitchens, shows in 3D, and is priced by size (the Pricing page
     rate is for the size shown next to it). The PDF says, for example, "Concealed handle, 300 mm".
6. **Polish.** Bigger handle picker with pictures, clear on/off rows for door options, the
   default 3-door wardrobe no longer shows warnings, the "Add box" button no longer wraps,
   and the unit strip shows the unit name when you point at it.

## Open it as a desktop app

**Option A, quickest (no install):** start the designer as usual, open it in **Microsoft Edge**
or **Google Chrome**, then:
- Edge: menu **⋯ → Apps → Install this site as an app**.
- Chrome: menu **⋮ → Cast, save and share → Install page as app** (or the install icon in
  the address bar).

It then opens in its own window with the Cubik Spaces icon, from the Start menu and the
taskbar. This also works with the online address, if you host the designer.

**Option B, a Windows program with an installer** (in the project folder, once):

```
npm run desktop:build
```

This downloads Electron the first time, then makes
`desktop\release\The Cubik Spaces Designer Setup 1.0.0.exe`. Run it to install. The app gets a
desktop shortcut. When opened it shows the logo, starts the designer on this computer for you
(the database must be running), and stops it again when you close the window.
To try it without installing: `npm run desktop`.
To open an online address instead, put it in `desktop\app-config.json` as `"url"`.

# Earlier: 3-wall rooms, wardrobe lights and a better render, round 5 (14 Dec 2026)

## How to update

1. Stop the app (Ctrl + C in the terminal).
2. Unzip into a fresh folder and copy your old `server\.env` into the new `server` folder.
3. Start the database first (Docker Desktop, then `docker compose up -d`).
4. Run these one by one:

```
npm install
npm --prefix server install
npm --prefix server run db:deploy
npm run dev:all
```

`db:deploy` adds one column so a saved wardrobe keeps its lights. No new npm packages.
Your customers, projects, plans and quotations stay.

## What changed

1. **Kitchen in a real room with 3 walls.** Every kitchen, TV unit and other unit now stands
   in a room with walls A, B and C, a ceiling, a tiled floor, skirting and a window on a
   free side wall. The wall nearest the camera hides itself so you can always see in.
   - Straight kitchens get the two side walls too; L and U shapes use their own walls.
   - New button in step 5: **Light all 3 walls**. It puts wall washers on walls A, B and C,
     spaced by wall length. Each wall light now has a "Wall A / B / C" choice.
   - The cove LED strip runs round all 3 walls and is priced on that length.
2. **Wardrobe designer, clearer.** The tabs are now the same 5-step rail as the kitchen:
   1 Designs, 2 Boxes, 3 Finishes, 4 Extras, 5 Lights.
   - Step 2 opens with a to-scale front view of the boxes (width, shelves, drawers, hanging
     rod). Tap a box there to edit it.
   - The left panel is wider, so nothing is squeezed.
3. **Wardrobe lights (new step 5).** Downlights, COB spots, panel, track, cove strip,
   wall light, wall washer and shelf LED profiles inside the boxes.
   - The wardrobe stands in its own room (wood floor, ceiling, window), with an evening view.
   - Lights are priced in the estimate, listed in the quotation PDF under LIGHTING, and
     saved with the project.
4. **Better render.** Ceiling no longer looks dark by day, light glows on walls show only in
   the evening view, a soft light bounces up from the floor, the camera looks into the room
   from the open side.

## Checked

- App and server type checks and the production build pass. Prisma schema is valid.
- Kitchen: day, evening and SketchUp views with all 3 walls lit.
- TV unit room view.
- Wardrobe: new 5-step panel, day and evening with doors open, SketchUp view.
- Quotation PDF for a wardrobe with lights: the LIGHTING lines and the lighting row show.

Screenshots are in `docs/screenshots/round-5`.

# Earlier: lights, click to open and SketchUp look, round 4 (14 Dec 2026)

## How to update

1. Stop the app (Ctrl + C in the terminal).
2. Unzip into a fresh folder and copy your old `server\.env` into the new `server` folder.
3. Start the database first (Docker Desktop, then `docker compose up -d`).
4. Run these one by one:

```
npm install
npm --prefix server install
npm --prefix server run db:deploy
npm run dev:all
```

No new tables and no new npm packages this time. Your customers, projects,
plans and quotations stay. Old kitchens simply have no lights until you add them.

## What changed

1. **Wall and ceiling lights (new step 5 "Lights").** In the kitchen, TV unit, puja unit,
   crockery unit and utility unit designers.
   - Ceiling: recessed downlight, COB spot, surface panel, pendant, track light, cove LED strip.
   - Wall: under-cabinet LED profile, wall light (up and down), wall washer, shelf and niche LED profile.
   - "Add suggested lights" puts in a sensible set for the unit (for example 4 downlights and an
     under-cabinet strip for a kitchen; cove, 3 wall washers and a shelf profile for a TV unit).
   - Each light has a count (or a length in feet for strips, worked out from the design),
     warm, neutral or cool white, and for wall lights the wall they sit on.
   - The 3D shows the fittings on a ceiling, with the light pools on the walls and counter.
     **Evening view** (bulb button, or the switch in step 5) dims the room so the lights glow.
2. **Lights in the price.** They show under **Lighting** in "See the full breakdown", in the
   quotation PDF (and a Lighting row in the specification) and in the full house quote.
   Rates are in **Price Management**, "Lighting": downlight Rs. 650, COB Rs. 850, panel Rs. 1,200,
   pendant Rs. 3,500, track spot Rs. 1,800, wall light Rs. 1,800, wall washer Rs. 1,500,
   cove strip Rs. 180/rft, under-cabinet profile Rs. 450/rft, shelf profile Rs. 400/rft.
   Change them to your own rates.
3. **Click to open.** In the 3D view, click any drawer to pull it out, any hinged door
   (bottom, overhead, loft, wardrobe shutter) to swing it open, and a sliding shutter to slide it.
   Click again to close. The open and close buttons on the right still open everything at once.
4. **SketchUp style view.** The compass button on the right of the 3D view (kitchen and wardrobe)
   switches to a clean drawing look: flat, bright light and dark outlines on every edge, like a
   SketchUp model. Screenshots, the full house pictures and the quotation pictures taken while it
   is on use this look too. Click it again for the realistic view.
5. **Download for SketchUp (.dae).** The house button on the right of the 3D view saves the design
   as a COLLADA (.dae) file with its colours. In SketchUp: File, Import, choose "COLLADA File (*.dae)".
   Sizes are in metres. Note: this is not a native SketchUp (.skp) file, and a true SketchUp render
   still needs SketchUp itself. The file was checked with a COLLADA reader, not inside SketchUp.
6. Small fixes: the TV, puja, crockery and utility designers now say "This TV unit" and so on
   instead of "This kitchen", and the label under the project name shows the unit type.

Lights are not yet in the wardrobe designer.

## Checked

- Typecheck and production build pass (app and server).
- In the browser: suggested lights in a kitchen and a TV unit, day and evening views, pendants,
  click to open on kitchen drawers, base doors and loft doors, wardrobe hinged and sliding shutters,
  the SketchUp style view on kitchens and wardrobes, the price breakdown and the Price Management rates.
- A quotation PDF with lights shows the Lighting section and the specification row.
- The .dae download opens in a COLLADA reader: 513 parts, about 22,000 triangles.
- The server accepts kitchens with lights and the new lighting rates.

Screenshots are in `docs/screenshots/round-4`.

# Earlier: floor plans and full house, round 3 (13 Dec 2026)

## How to update

1. Stop the app (Ctrl + C in the terminal).
2. Unzip into a fresh folder and copy your old `server\.env` into the new `server` folder.
3. Start the database first (Docker Desktop, then `docker compose up -d`).
4. Run these one by one:

```
npm install
npm --prefix server install
npm --prefix server run db:deploy
npm run dev:all
```

`db:deploy` adds one new table for floor plans. Your customers, projects and
quotations stay. No new seed is needed. New npm package: `pdfjs-dist` (reads PDF
plans in the browser), installed by `npm install`.

## What changed

1. **Floor Plans (new screen).** Open it from the sidebar, the Customers page
   (plan icon) or the Full House page.
   - **Upload** a photo, scan or PDF of the plan (the first PDF page is used), or start a blank sheet.
   - **Set the scale once:** click two ends of a wall you know and type its length (like `11'0"`).
     Or select a room and type its width; that sets the scale too.
   - **Mark rooms:** drag a box over each room (R). Edges snap to the rooms next to it.
     Type the exact width and length in feet and inches and the box fits exactly.
     Room names set the room type (kitchen, bedroom, puja, utility, toilet and so on).
   - Every room shows its name, size and sft, with clean dimension lines.
     The eye button hides the drawing to show only the measured plan.
   - The plan saves by itself ("All changes saved" at the top).
2. **Design from the plan.** Select a room, pick what to design and click its walls on the plan:
   - Kitchen: 1 wall straight, 2 walls L or parallel, 3 walls U. The wall lengths go straight into the kitchen designer.
   - Wardrobe: one wall, 7 feet high with a loft.
   - TV unit, puja unit, crockery unit and utility unit work the same way.
   - "Design it now" opens the 3D designer; the back arrow brings you back to the plan.
     "Add" puts it on the plan and in the full house quote without leaving.
   - Each design shows as a coloured band on its wall, with its price in the room panel.
3. **TV unit, puja unit, crockery unit and utility unit are real designers now,** using
   the same 3D designer, boxes, accessories and pricing as the kitchen (with ready sizes for each).
   The old "planned module" pages are gone.
4. **Full house quote covers every room on the plan.** The page shows the plan, every room
   with a front view picture, and the total. The quotation PDF now has a measured
   **floor plan page** after the summary, with numbered bands that match the room pages.
5. **New look across the tool:** new sidebar grouped into Design, Sales and Setup, a new dashboard
   with a "Start from a floor plan" button and tiles for every unit, softer cards, cleaner forms and
   gentle page animations.
6. **Gola handles:** still at the top of bottom doors and drawers, and at the bottom edge of overhead
   doors. Tell us if you want them at the top of overhead doors too.

## Checked

- Traced the sample 1710 sft 3BHK plan: all 11 rooms came out at their exact sizes
  (scale set from the 11' kitchen wall).
- Designed from it: L kitchen (11' + 8' 1"), wardrobes in all three bedrooms, TV unit,
  puja unit and utility unit. Full house quotation made with the floor plan page
  (`docs/sample-full-house-quotation.pdf`).
- Server with PostgreSQL: migration applied; saving a plan with a picture, reading it back,
  saving again without re-uploading, refusing bad data, unknown customer, sign-in required, delete.
- Typecheck and production build pass. Screenshots are in `docs/screenshots/round-3/`.

# Earlier: kitchen designer, round 2 (13 Dec 2026)

## How to update

1. Stop the app (Ctrl + C in the terminal).
2. Unzip into a fresh folder and copy your old `server\.env` into the new `server` folder.
3. Start the database first (Docker Desktop, then `docker compose up -d`).
4. Run these one by one:

```
npm install
npm --prefix server install
npm --prefix server run db:deploy
npm --prefix server run db:seed
npm run dev:all
```

`db:deploy` adds one small change for full house quotations. Your customers, projects
and quotations stay. `db:seed` adds the new gloss laminates. If the seed cannot reach
the database it now says so in plain words and tells you what to run.

## What changed

1. **"Estimated amount"** replaces "Estimated investment" everywhere (designer,
   presentation, quotation dialog and PDF).
2. **Hinges show only the count.** The cost is inside the unit price, so totals did
   not change. The quotation line reads "Included".
3. **Gola handles placed like a real kitchen.** Bottom doors and drawers have the gola
   channel at the top of the shutter. Overhead doors have it at the bottom edge,
   where you reach them from below. Lofts get a knob, or "Plain (push open)", your
   choice in Finishes.
4. **Simpler, clearer designer.** Four steps on the left (Layout, Units, Finishes,
   Extras) with picture tiles instead of long lists, a small wall plan you tap, and a
   strip that shows the wall to scale with the space left. Click any unit to edit it
   on the right. With nothing selected, the right side shows the Estimated amount and
   what the kitchen has.
5. **Bottle pull-out** is its own tile in Units (9" by default) and in Extras.
6. **Accessories are priced in the quote only.** While designing you pick them
   without prices. Their prices appear under an Accessories heading in the breakdown
   and in the PDF.
7. **More realistic 3D, close to your reference photo.** New gloss laminates (Sage Mint,
   Pastel Mint, Ivory), black-framed glass overhead units with warm light and glassware
   inside, LED strip under the overheads and along the plinth, steel grey granite top,
   and a straighter camera. The L-shape 10' + 4' layout now starts in sage gloss with
   gola handles.
8. **Full house quotation.** New "Full House Quote" page: all rooms of one customer,
   edit any room, add rooms, tick what to include, optional extra discount for the
   house, then one PDF with a summary page and one page per room with its picture.
   The server prices every room again, so the total cannot be changed by hand.
9. **Seed fix.** `db:seed` gives a clear message when the database is not running or
   the tables are missing, and works on a new database and on your existing one.

## Checked

- Frontend and server type checks, production build.
- Migrations and seed on a new database, on an existing one, run twice, with the
  database stopped and before migrations.
- API test: full house quotation for a kitchen and a wardrobe (total matches the
  rooms, extra discount, rooms of two customers refused, approve).
- Screenshots of the designer steps, the full house page and the house PDF are in
  `docs/screenshots`.

---

# Earlier: modular kitchen update (13 Dec 2026)

## How to run it on your Windows computer

1. Stop the app if it is running (Ctrl + C in the terminal).
2. Unzip this folder over a fresh folder (keep your old `server\.env` file and copy it
   into the new `server` folder).
3. In the project folder, run these one by one:

```
npm install
npm --prefix server install
npm --prefix server run db:deploy
npm --prefix server run db:seed
npm run dev:all
```

`db:deploy` adds the new kitchen tables to your database. Your existing customers,
projects and quotations are not touched. `db:seed` adds the new pastel and digital
laminates, switches on the Kitchen module and adds the default kitchen rates. Your
own prices and laminates are kept.

Then open http://localhost:5173. In demo mode (`npm run dev` with no database) the
new laminates and kitchen designer work too.

## What changed

1. **Feet and inches everywhere.** Sizes are shown as `7' 6"` and you can type
   `2'6"`, `2 6` or `2.5` (a plain number means feet). The wardrobe is still saved
   in mm inside, so old designs open as before.
2. **Wardrobe boxes.** Type a width (for example `2'`) and press Add to put a new box
   on the right. Each box has + / − for internal shelves and drawers.
3. **Kitchen Designer** (new menu item and dashboard tile):
   - Ready layouts: L-shape 10' + 4', straight 10', U-shape, parallel, or blank.
   - Type a box width and press Enter. The box goes next to the last one. The bar
     shows how much of the wall is left, and "Fill the … left" fills the rest.
   - Box types: doors with shelves, tandem drawers, sink, hob, corner, tall/pantry,
     open, and spaces for fridge, chimney, dishwasher or window.
   - Corner boxes take a magic corner, a corner carousel or a corner space unit,
     and show the mechanism in 3D.
   - Overhead and loft rows: one click copies the bottom boxes up. Each overhead
     or loft box can have its own height and depth, and the whole row has height,
     depth and "fit loft up to the ceiling".
4. **Drawers.** Add or remove drawers in any box, choose tandem box or basket
   (basket size is picked from the box width), and add a cutlery tray, 6 inch or
   8 inch plate tray, cup and saucer or thali tray. Open the drawers in 3D to see them.
5. **Accessories sized to the box.** Bottle pull-out, pantry unit, rolling shutter,
   profile glass door, lift-up, waste bin and the corner units. Each can be added
   and removed. If an accessory doesn't fit the box, it says why (for example
   "needs a narrow box, 6" to 15" wide"). Prices grow with the box size.
6. **Laminates.** 24 pastel and 14 digital (printed) laminates added to the
   catalogue. In the kitchen you can pick them for all fronts, or separately for
   bottom, overhead, loft, inside, and for a single box.
7. **More realistic 3D.** Softer shadows, warmer lighting, tiled floor and
   backsplash, counter top, sink, hob, chimney and an LED strip under the overhead
   units.
8. **Quotations and PDF** work for kitchens, with a box by box specification.
9. **Price Management** has a new "Modular kitchen rates" section for all of the above.

## Standard sizes used as defaults (all can be changed)

- Bottom boxes: 30" box on 4" legs, 24" deep, 1" counter top (counter top at 35", about 2' 11")
- Overhead boxes: 28" high, 12" deep, bottom at 55" from the floor (20" above the counter)
- Loft: 22" high, 12" deep
- Ceiling: 9'
- Corner box: 3' wide on the long wall, with a blind panel
- Drawers: first drawer 6", then 10"
- Bottle pull-out: door boxes 6" to 15" wide. Pantry: tall units 1' to 2' 3" wide. Magic corner: corner box 3' and above. Corner carousel and corner space unit: 2' 9" and above.

## For the developer

- New table `kitchen_configurations` (one per kitchen project, design kept as JSON in inches),
  new columns `pricing_rules.kitchen` and `quotations.kitchenSnapshot`.
  Migration: `server/prisma/migrations/20261213150000_kitchen_designer`.
- Kitchen code: `src/features/kitchen`, `src/components/kitchen`,
  `src/three/models/ParametricKitchen.tsx`, `src/three/KitchenScene.tsx`,
  `src/pages/KitchenDesignerPage.tsx`.
- The server re-prices kitchen quotations with the same code as the browser
  (`server/services/shared.ts`).
