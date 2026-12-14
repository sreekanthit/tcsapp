# The Cubik Spaces – Live 3D Wardrobe and Modular Kitchen Designer

A web app for designing wardrobes and modular kitchens with your customers during
sales meetings. You can change sizes (in feet and inches), boxes, drawers,
accessories, shutters and laminates on a live 3D model, see the price update
immediately, switch to a clean customer presentation view, and create a PDF
quotation. You can also upload the customer's floor plan, mark every room with exact
sizes and design each room from its walls. See `CHANGES.md` for what is new.

- **Frontend:** React + TypeScript + Vite, Material UI, Redux Toolkit, React Three Fiber / Three.js / Drei
- **Backend:** Node.js + Express, PostgreSQL, Prisma ORM
- **Files:** AWS S3. Without AWS, files are saved on your computer automatically.

---

## 1. Try it first (no installation)

Open the online demo link that was shared with you, then sign in with the pre-filled
**demo admin** account. In the demo, data is saved only in that browser.

The app also has the same **demo mode** on your computer. If you start only the
website without the database, it works the same way.

---

## 2. What you need on your Windows computer

Install these once:

| What | Where | Notes |
|---|---|---|
| **Node.js 22 LTS** (20 or newer works) | https://nodejs.org | Keep the default options. Close and reopen VS Code afterwards. |
| **VS Code** | https://code.visualstudio.com | You already have this. |
| **A PostgreSQL database**, choose **one** | | |
| ↳ Option A: **Docker Desktop** (easiest) | https://www.docker.com/products/docker-desktop | It runs the database for you with one command. |
| ↳ Option B: **PostgreSQL 16 for Windows** | https://www.postgresql.org/download/windows/ | During setup, remember the password you choose for the `postgres` user. |

To check Node is installed, open a terminal and type `node -v`. It should show
`v20` or newer.

---

## 3. First-time setup (about 10 minutes)

1. **Unzip** `cubik-spaces-designer.zip`, for example to `C:\Projects\cubik-spaces-designer`.
2. Open **VS Code**. Choose **File → Open Folder…** and pick that folder.
3. Open a terminal with **Terminal → New Terminal**. The commands below go there.
4. **Create the settings file** for the server:
   ```
   copy server\.env.example server\.env
   ```
   Open `server\.env` and change:
   - `JWT_SECRET`: any long random sentence.
   - `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`: the first admin login.
5. **Start the database.**
   - *Option A (Docker):* open Docker Desktop and wait until it says "running", then run:
     ```
     docker compose up -d
     ```
     The default `DATABASE_URL` in `.env` already matches this, so you don't need to change it.
   - *Option B (installed PostgreSQL):* open **SQL Shell (psql)** from the Start menu.
     Press Enter for the defaults, type your `postgres` password, then paste:
     ```sql
     CREATE USER cubik WITH PASSWORD 'cubik' CREATEDB;
     CREATE DATABASE cubik_spaces OWNER cubik;
     ```
6. **Install everything and create the tables** (one command):
   ```
   npm run setup
   ```
   This installs the packages, creates all database tables and adds starting data:
   the admin user, sample laminates, hardware, preset designs, and pricing at ₹1,450/sq.ft.

## 4. Running the app every day

```
npm run dev:all
```

Then open **http://localhost:5173** in Chrome or Edge and sign in with the admin email
and password from `server\.env`.

- Press **Ctrl + C** in the terminal to stop the app.
- If you used Docker, the database keeps running in the background.
  `docker compose down` stops it, and your data is kept.
- **Demo mode without a database:** run `npm install` and then `npm run dev`. The app
  notices there is no server and keeps data in the browser.
  Demo logins: `admin@cubikspaces.in` / `admin123` and `designer@cubikspaces.in` / `designer123`.

---

## 5. Quick tour

| Screen | What it does |
|---|---|
| **Dashboard** | Shortcuts to every module, key numbers and recent projects. |
| **New Customer Design** | Add a customer, name the project, pick a starting wardrobe, then open the designer. |
| **Sizes** | Every size is shown and typed in **feet and inches**. Type `2'6"`, `2 6` or `2.5` (a plain number means feet). |
| **Wardrobe Designer** | **Left panel:** designs, boxes (type a width like `2'` and press Add to put a new box on the right; each box has + / − for internal shelves and drawers, and can be removed), the full material library and accessories. **Centre:** the 3D model; drag to rotate, scroll to zoom, plus Front / Side / Internal / Top views, open or close shutters and drawers, and a 360° turntable. **Right panel:** dimensions, laminates, shutters, hardware and the live price. **Top bar:** save, customer presentation and generate quotation. Undo is Ctrl + Z. |
| **Customer presentation** | A large 3D view with your branding, the selected finishes, the specification and the estimated cost. There are no technical controls. Press Esc or click "Back to editing" to return. |
| **Quotations** | Every quotation, marked **Estimated** or **Approved**. Admins can approve or reject. You can download any PDF again. |
| **Material Catalogue** | Browse laminates. Admins can add materials, upload texture photos, change prices and mark items out of stock. |
| **Price Management** (admin) | Base rate (₹1,450/sq.ft by default), drawers, shelves, hinges, sliding track, handles, shutter styles, accessories, installation %, GST, maximum discount, company details for the PDF, and terms & conditions. |
| **Administration** (admin) | Business overview, user accounts (add designers here) and a data backup download. |
| **Kitchen Designer** | Four steps down the left side. **1 Layout:** pick a ready layout (L-shape 10' + 4' in sage gloss, straight, U-shape, parallel) or a shape, then type the wall lengths in feet. **2 Units:** tap a wall on the small plan, choose Bottom, Overhead or Loft, pick a width and tap a unit (door, drawers, sink, hob, bottle pull-out, corner, waste bin, tall, pantry, open, fridge or dishwasher space; glass, lift-up, rolling shutter and chimney space overhead). The strip shows the wall to scale with the space left; "Fill the gap" and "Match bottom" do the rest. **3 Finishes:** laminates for everything or for bottom, top, loft and inside, door style, handle (gola, profile, bar, knob, handle-less; with gola the lofts get a knob or push-to-open), handle colour and the counter top. **4 Extras:** every accessory with the units it is used in; add it to the selected unit or make a new unit sized for it. **Right side:** tap a unit in 3D or in the strip to change its type, width, shelves, drawers, trays and accessories; with nothing selected it shows the Estimated amount and what the kitchen has. Accessory prices are not shown here; they appear under Accessories in "See the full breakdown" and in the quotation. |
| **Full House Quote** | Pick a customer to see all their rooms (kitchen and wardrobes) with pictures and amounts. Tap "Edit design" to open a room; the back arrow brings you back. "Add a room" starts a new kitchen or wardrobe for that customer. Tick the rooms, add an extra discount for the whole house if you want, and "Create full house quotation" makes one PDF: page 1 has every room and the house total, then one page per room with its 3D picture, specification and items. Also on the Customers page (house icon). |
| **Laminates** | The catalogue now has 24 pastel and 14 digital (printed) laminates. In the kitchen, pick them for all fronts or separately for bottom, overhead, loft and inside. |
| **Floor Plans** | Upload the customer's plan (photo, scan or PDF) or start a blank sheet. Set the scale by clicking two ends of a known wall and typing its length. Drag a box over each room (R) and type its exact width and length. Select a room, pick Kitchen, Wardrobe, TV unit, Puja unit, Crockery unit or Utility unit and click its walls: the sizes go straight into the designer. "Design it now" opens it in 3D; "Add" keeps you on the plan. The plan is printed as a measured page in the full house quotation. Keys: V select, R draw room, S set scale, Delete removes a room, scroll to zoom, Space + drag to move. |
| **TV Unit / Puja Unit / Crockery Unit / Utility** | The same 3D designer as the kitchen, with ready sizes for each unit. Open from the sidebar, the dashboard tiles, a floor plan room or "Add a room" on the Full House page. |
| **Lights** | Step 5 in the kitchen, TV, puja, crockery and utility designers. Add ceiling lights (downlight, COB spot, panel, pendant, track, cove strip) and wall lights (under-cabinet profile, wall light, wall washer, shelf profile), or tap "Add suggested lights". Set the count or strip length, warm, neutral or cool white, and the wall. The bulb button shows the evening view. Lights are priced under Lighting in the breakdown and the quotation; rates are in Price Management. |
| **3D view extras** | Click any drawer, door or shutter to open or slide it. The compass button switches to a clean SketchUp style drawing. The house button downloads a .dae file you can bring into SketchUp with File, Import. |

### How the kitchen price is calculated
Front area of each row × its rate (bottom, overhead, loft and tall units have their
own rates; open boxes are cheaper), plus laminate upgrades, handles,
tandem drawers or baskets, drawer trays, shelves, the sink unit, accessories (a fixed
price plus a price per inch of box width, or per sq.ft for rolling shutters and
profile doors), the counter top if you include it, installation %, discount and GST.
Hinges are counted (2 to 4 per door by door height) and their cost is inside the
unit price, so the quotation shows only how many there are. Accessories and drawer
trays are listed last, under their own Accessories heading.
All kitchen rates are in **Price Management → Modular kitchen rates**.

### How the wardrobe price is calculated
Base rate × front area (width × height), plus:
- loft
- laminate upgrades: external on shutter area, internal on front area
- shutter style
- hinges or the sliding track
- handles, drawers, shelves, rods and partitions
- accessories
- installation %
- discount, then GST (shown on the PDF as CGST + SGST)

All of these rates can be changed in **Price Management**. On the server, the
price of each quotation is calculated again before saving, so the quotation always
uses the current approved rates. Every price change is kept as a new version, so
older quotations keep the rates they were created with.

---

### AI follow-up calls and messages

Customers → phone icon opens the Follow-up window (AI call, WhatsApp or email message, site
update). Leads & Follow-ups, Calls Dashboard, Offers and AI Calling Setup are in the sidebar. It runs in test mode
until you add the accounts listed in [docs/AI-CALLING.md](docs/AI-CALLING.md).

### Billing & Invoices

Sales → Billing & Invoices: payment schedule per order, an invoice for every payment
(amount, date, pending balance) sent by WhatsApp or email, payment reminders, and a client
agreement draft. See [docs/BILLING.md](docs/BILLING.md).

## 6. 3D models: parametric now, Blender GLB later

There are no Blender files yet, so the wardrobe is **built in code from your sizes**
(`src/three/models/ParametricWardrobe.tsx`). That is why every dimension and section
can be changed live. Laminate changes update the 3D surfaces immediately: each
surface shares one material that is recoloured, and nothing is reloaded.

The app is ready for real GLB/GLTF models:
- **Load GLB** (upload icon on the 3D toolbar) shows any `.glb` file. The selected
  laminates are applied to it live.
- **Download GLB** (cube icon) saves the current design as a real `.glb` file that
  opens in Blender. A sample is included at `public/models/cubik-3door-sample.glb`.
- When your Blender models are ready, follow `public/models/README.md`. Name the
  meshes `EXT_`, `INT_`, `HDL_` and `GLS_`, then set `glbUrl` on a preset in
  `src/features/wardrobe/models.ts`.

---

## 7. Going live on AWS (when you're ready)

1. **Database:** create a PostgreSQL database on **AWS RDS** (or Neon / Supabase).
   Put its address in `DATABASE_URL` in `server\.env`, then run:
   `npm --prefix server run db:deploy` and `npm --prefix server run db:seed`.
2. **File storage (S3):** create an S3 bucket, for example in the `ap-south-1` Mumbai region.
   - Allow public read for the `textures/`, `snapshots/` and `quotations/` folders,
     or put CloudFront in front of the bucket.
   - Add a CORS rule that allows `GET` from your website domain. The PDF generator
     needs this to read stored screenshots.
   - Fill in `AWS_S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`
     (or set `AWS_USE_INSTANCE_ROLE=true` on EC2).
   - If these are left empty, files are saved in `server\uploads` instead.
3. **App server:** on an EC2 / Lightsail machine or Elastic Beanstalk with Node 22, run:
   ```
   npm run setup
   npm start
   ```
   `npm start` builds the website and serves it together with the API on port 4000.
   Put it behind HTTPS, for example with a load balancer or nginx.
4. Set `NODE_ENV=production` and a strong `JWT_SECRET`.

---

## 8. Project structure

```
src/                      React app
  components/             reusable UI: layout, dashboard, wardrobe, viewer3d, materials,
                          pricing, quotation, presentation, customers, common
  features/               logic + Redux slices: wardrobe (designs, layout engine),
                          kitchen (boxes, layout, pricing, presets),
                          materials, pricing (engine), customers, projects, app (login)
  three/                  3D: models, materials, lighting, controls, animations
  services/               API client (server or demo mode), quotation PDF builder
  store/  hooks/  types/  utils/  pages/
server/                   Node + Express API
  controllers/  routes/  services/  middleware/
  prisma/schema.prisma    all 14 tables with foreign keys (kitchen designs included)
  prisma/seed.ts          starting data
public/models/            put Blender GLB files here
docker-compose.yml        local PostgreSQL
```

To add another designer module (bedroom and so on), see the notes at the top of
`src/pages/ModulePage.tsx`. The materials, pricing rules, projects, quotations and
3D viewer tools are shared, so they don't need to change.

---

## 9. Things to replace with your real details

- **Company address, phone, email and GSTIN** on quotations: Price Management → Company details.
- **Laminate names and codes:** the catalogue is sample data, and the codes are only
  examples. Edit them in the Material Catalogue, or in `src/features/materials/catalogue.ts`
  before running the seed.
- **Logo:** `src/components/layout/Logo.tsx` (screen) and `drawLogo` in
  `src/services/quotationPdf.ts` (PDF).
- **Terms & conditions:** Price Management.

---

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| `'npm' is not recognized` | Install Node.js, then close and reopen VS Code. |
| `Can't reach database server at localhost:5432` | Start the database: open Docker Desktop and run `docker compose up -d`, or start the PostgreSQL service in Windows Services. |
| `npm run setup` fails at `db:deploy` with a password error | Check that `DATABASE_URL` in `server\.env` has the right user, password and database name. |
| "No pricing rules found" | Run `npm --prefix server run db:seed`. |
| `db:seed` stops with "Could not connect to PostgreSQL" (or `tsx prisma/seed.ts` exit code 1) | The database is not running yet. Start it (Docker Desktop, then `docker compose up -d`), then run `npm --prefix server run db:deploy` and `npm --prefix server run db:seed` again. |
| `db:seed` says "The database tables are missing or out of date" | Run `npm --prefix server run db:deploy` first, then the seed. |
| The 3D view is blank | Use the latest Chrome or Edge, and turn on *Settings → System → Use graphics acceleration*. |
| Sign-in says "Demo mode" but you wanted the database | The API server isn't running. Use `npm run dev:all`, not `npm run dev`. |
| Port 5173 or 4000 is already in use | Close the other terminal that is running the app, or change `PORT` in `server\.env`. |

Useful commands:
- `npm --prefix server run db:studio` opens a simple database viewer in your browser.
- `npm run typecheck` checks the code for errors.
