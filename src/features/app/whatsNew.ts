/**
 * Release notes shown once after each update ("What's new"). To announce an
 * update, add an entry at the TOP of RELEASES with a new version. The app
 * shows every entry the person hasn't seen yet, the newest first.
 */
export interface Release {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export const RELEASES: Release[] = [
  {
    version: '1.26.0',
    date: '31 Dec 2026',
    title: 'Sales Agents: AI phone call that fixes the visit',
    items: [
      'New "AI call to customer" in Sales Agents. Enter only the name and mobile number: the AI asks for the flat size, budget and work needed, in Telugu, English or Hindi, and fixes the visit.',
      'The AI now asks whether the designer should come to the home or the customer will visit the office. The answers and the visit date come into Sales Agents, and the drafts use them.',
      'Try it with a test call in the browser: nobody is phoned. Real calls need a calling account; see AI Calling Setup.',
    ],
  },
  {
    version: '1.25.0',
    date: '31 Dec 2026',
    title: 'Sales Agents: automatic first message (optional)',
    items: [
      'New switch in Sales Agents: "Send the first message automatically". It is off, and it can be turned on only after the WhatsApp Business API is set up.',
      'When it is on, the Lead Agent sends the approved first message by itself, only to customers you tick as agreed, and never twice in 24 hours. The other two messages stay drafts.',
    ],
  },
  {
    version: '1.24.1',
    date: '31 Dec 2026',
    title: 'Sales Agents: open a draft in WhatsApp',
    items: [
      'Every draft in Sales Agents has an "Open in WhatsApp" button. It opens the customer\'s chat with the message filled in. You check it and press send there; nothing is sent by itself.',
      'Type the number with or without +91. If it is missing, you can add it above the drafts.',
    ],
  },
  {
    version: '1.24.0',
    date: '30 Dec 2026',
    title: 'Sales Agents',
    items: [
      'New "Sales Agents" in the left menu under Work. Enter the customer name, phone, flat size, budget and requirement, then press Start Sales Agents.',
      'Five agents work one after the other: Lead, Follow-up, Quotation, Visit and Closing. Each card shows its status and last task.',
      'A 3D office shows the five people at their desks with computers and mobiles. The camera goes to whoever is working. "Skip to the drafts" ends it early.',
      'You get a WhatsApp first message, an office or site visit invitation, a follow-up message for tomorrow and a next step date.',
      'If the size or budget is missing, the agents ask for it and do not start. Nothing is sent: the drafts are yours to edit and copy.',
    ],
  },
  {
    version: '1.23.0',
    date: '23 Dec 2026',
    title: 'Room size, L from either side, dark studio and Draw a unit',
    items: [
      'Kitchen step 1 is now "Room": enter the room length and width and the room is drawn to that size. A warning shows when a run is longer than the room.',
      'L and U kitchens can start from the left or the right corner (Corner side: Left / Right).',
      'A dark studio view with a floor grid. The moon button in the 3D tools switches back to the light view.',
      'Mark doors, windows, switchboards, gas and water points on the walls. They are drawn in 3D and used by Check.',
      'New top bar: + Add (bottom, overhead, loft or tall box, or Draw a unit), Check and Export. The view buttons are at the bottom and a status line shows the picked box.',
      'Check lists problems such as a box covering a window, a door or a switchboard, a sink far from the water point or a hob far from gas. Tap one to pick the box; some have a Fix button.',
      'Cutting list with every board, the number of 8\' x 4\' sheets, sheet diagrams, edge band and hardware. Download as PDF or CSV.',
      'Export a package PDF: 3D picture, front views of each wall, the check list and the cutting list in one file.',
      'New "Draw a unit" for wardrobes, TV units, shoe racks, crockery and study units: draw shelves and dividers on the front, give each space a door, two doors, drawer, flap or open shelf, add a hanging rod, and see it in 3D with the doors open.',
      'Draw a unit exports an A3 drawing sheet (front shut, front with inside sizes, side section, 3D picture, materials list, title block), a DXF for AutoCAD and a cutting list, and adds itself to a quotation.',
    ],
  },
  {
    version: '1.22.0',
    date: '22 Dec 2026',
    title: 'Layout from Quote reads real plans and quotations',
    items: [
      'A floor plan with no text inside (a scanned PDF or a phone photo) is now read by a free reader built into the app: room names and sizes like 10\'0"x12\'0" or 3050x3660. No AI key needed, nothing is sent anywhere.',
      'A size the reader misses is read again with a closer look under the room name.',
      'Quotations laid out in columns (S.No, Particulars, Description, Area) are read item by item, with sizes and the room heading above them.',
      'Items say which wall they go on ("Base unit – East wall") and the layout follows it. North is taken as the top of the plan unless you set it.',
      'Rooms whose door the plan does not mark are still drawn, with the door at a sensible place and a note to move it. A puja area is drawn with an open side.',
      'Drawing Room and Dining Area in the quotation both go to a Drawing/Dining room on the plan. Washrooms go to a toilet.',
      'Panels, beadings, lofts, overhead cabinets and services are listed under "Not drawn" instead of "does not fit".',
    ],
  },
  {
    version: '1.21.1',
    date: '22 Dec 2026',
    title: '2D layout button on quotations',
    items: ['Quotations has a "2D layout" button, and each quotation has one at the top. It opens Layout from Quote with that quotation filled in; then upload the floor plan.'],
  },
  {
    version: '1.21.0',
    date: '22 Dec 2026',
    title: 'Layout from a quotation, and a neater menu',
    items: [
      'New "Layout from Quote": upload a floor plan (PDF, or a picture) and a quotation (PDF, or pick one of your quotations). The app puts each item in its room with sizes and draws every room.',
      'Items that do not fit are listed with the reason, such as "needs 12\' of free wall; the longest free stretch is 3\' 3\"" or "no Living room on the plan".',
      'Room sizes, doors and items can be corrected before the layout is drawn, and each room drawing can be downloaded.',
      'The left menu is grouped under Work, Designs and Money. Less used screens (Code Generator, Settings, TV unit and more) are under More.',
      'Design Agent shows its results in tabs: 2D Layout, Units, Materials, 3D Prompt and Client Summary.',
      'Bigger page headings and more space between sections.',
    ],
  },
  {
    version: '1.20.2',
    date: '22 Dec 2026',
    title: 'Updates no longer stop on "EPERM ... query_engine"',
    items: ['The database step of an update now works even when another copy of the server is still running on the PC.'],
  },
  {
    version: '1.20.1',
    date: '22 Dec 2026',
    title: 'Design Agent is easier to find',
    items: ['Design Agent now has its own item in the left menu, and a Design Agent button on the dashboard.'],
  },
  {
    version: '1.20.0',
    date: '22 Dec 2026',
    title: 'Design Agent: room plan, units, materials, 3D prompt and client summary',
    items: [
      'New Designs > Design Agent. Enter the client, room type, size in feet, door, windows, style, colours, budget and special needs.',
      'If a detail is missing, the agent asks for it with quick answers instead of guessing.',
      'It draws a 2D top view to scale with every size, the door swing, windows and the walking space, and warns when a unit does not fit or blocks the door.',
      'Unit list with size, material and finish. Change any unit size and the plan is drawn again.',
      'Materials list with quantities. "Make quotation" opens a new quotation with the lines and the rates left blank.',
      'A ready 3D render prompt to paste into an image tool, and a short client summary in English and Tenglish (no price) to copy into WhatsApp.',
      'Save each design under the client and project name. Built in and free: no AI key, nothing is charged.',
      'Desktop app: if the server cannot start, it now says why instead of not opening.',
    ],
  },
  {
    version: '1.19.0',
    date: '22 Dec 2026',
    title: 'See the space left on a wall before you add a box',
    items: [
      'Kitchen: "Add a unit" shows the space left on the wall you are working on. A unit that is too wide shows "too wide", and tapping it explains how much space is left instead of adding it.',
      'A "Fit" width fills exactly the space that is left.',
      'When a wall is too long, the selected box shows by how much and offers to make it the size that fits.',
      'Wardrobe: the space left on the back wall is shown, and a new box that is too wide asks you to reduce the size. Box widths only go up to what fits.',
      'Sizes typed in mm now stay exact (700 mm stays 700 mm).',
    ],
  },
  {
    version: '1.18.0',
    date: '22 Dec 2026',
    title: 'Kitchen drawings with sizes, like furniture CAD programs',
    items: [
      'Kitchen designer: a new Drawing view shows the front of each wall to scale, with doors, hinge marks, drawers, glass doors and appliances. Download it as a PNG, or as a PDF with every wall.',
      'Blue size lines with arrows: one under each overhead box and one over each base box, the fridge height and width, and the heights of split doors written inside. In the drawing and in the 3D view, also in Customer presentation.',
      'Sizes in mm or in feet and inches. Type 700 mm (or 2\' 3½") in any size box; mm sizes are kept exactly.',
      'New units: cooking range (stove with oven), glass doors with a dish drainer rack, and doors in two rows. Pick which side a single door\'s hinges go on.',
      'A fridge space now goes up to the box above it, for a fridge column. Oak and walnut laminate worktops added.',
      'New ready layout "Straight 4170 mm (CAD style)" built from the kitchen in the reel.',
    ],
  },
  {
    version: '1.17.0',
    date: '18 Dec 2026',
    title: 'The app as a service: other interiors companies can now sign up and use it',
    items: [
      'A new company signs up from the sign-in page and gets a 14 day free trial. Each company sees only its own leads, customers, quotations, payments and team.',
      'Company Profile: each company adds its own logo, name and colours. They show on every screen and on quotation PDFs.',
      'Subscription page with Starter, Professional and Enterprise plans, monthly or yearly, usage against the plan and plan bills. Payments are in test mode: no money is taken.',
      'Administration now lets you change a team member\'s role or stop them signing in.',
      'Super Admin (The Cubik Spaces team only): every company with its plan, trial and usage. Give more trial days, change plan, pause or restart a company, and edit plans and prices.',
      'The Cubik Spaces keeps all its data, logins and look as the first company. Calls and WhatsApp for other companies stay in test mode.',
    ],
  },
  {
    version: '1.16.0',
    date: '16 Dec 2026',
    title: 'A new Quotations section: dashboard, five-step builder, follow-ups and a premium PDF',
    items: [
      'Quotations opens on a dashboard with Total, Draft, Sent, Approved and Rejected, a monthly chart, and lists of recent, waiting, approved and upcoming follow-ups.',
      'Create New Quotation walks you through five steps: customer, project type, rooms and items, pricing, and preview. A live preview sits beside the form, and drafts save themselves.',
      'Customers can be picked from your leads or typed in, so a quotation no longer needs a design code. Starting from a design code still works.',
      'Templates for 2BHK, 3BHK, 4BHK, Villa, Kitchen and Wardrobe add rooms and items without prices. Save any item as a reusable item with its usual rate.',
      'Quick quote makes a short quotation in one window. Optional material details and Basic, Premium and Luxury options.',
      'New statuses (Viewed, In negotiation, Expired), search and filters, duplicate, delete and revisions. A sent or approved quotation is never changed: you make a revision.',
      'Follow-ups list with Call, WhatsApp and Download buttons. Nothing is sent or called on its own; you press the button and send it yourself.',
      'The menu is grouped (Leads, Designs) and can be made narrow with the arrow button at the bottom.',
    ],
  },
  {
    version: '1.15.0',
    date: '15 Dec 2026',
    title: 'Wardrobes on the uploaded floor plan, optional kitchen sections and backside storage',
    items: [
      'Upload a floor plan PDF and the app reads its room names, sizes, wardrobe marks, doors and windows. It places each wardrobe on its wall to scale and marks it with a ? until you check and confirm it.',
      'Click a wardrobe on the plan to move it along a wall or onto another wall, drag its round ends to change the width, rotate, flip, change the type or remove it. Undo and redo with Ctrl+Z and Ctrl+Y.',
      'Each wardrobe is checked against the wall, the 9 ft 6 in ceiling, doors, windows, other units and walking space. Its front view and a 3D view of the room show beside the plan.',
      'Kitchen: base, overhead and loft can each be switched off or on. New backside storage adds pantry, utility, broom, full-height and wardrobe-style units on the wall behind you.',
      'Quotations now bring a kitchen in as separate lines: base, middle, loft, backside storage and pantry units, each ready for your own rate.',
    ],
  },
  {
    version: '1.14.2',
    date: '15 Dec 2026',
    title: 'Doors open only in presentation, standard 7 ft wardrobe and 2 ft loft',
    items: [
      'In the Kitchen and Wardrobe designers, doors and drawers stay closed while you design. They open only in Customer presentation, and close again when you go back to editing.',
      'New wardrobes start at 7 ft with a 2 ft loft under the fixed 9 ft 6 in ceiling. The sizes change only when you change them. Saved designs keep their sizes.',
      'Design Studio draws the wardrobe and kitchen to scale in the room, with the loft, plinth, wood grain, tiles, sink, hob and the ceiling line, so they look closer to the real thing.',
    ],
  },
  {
    version: '1.14.1',
    date: '15 Dec 2026',
    title: 'Overhead cabinets, loft and extra boxes',
    items: [
      'Site measurements for a kitchen now have Overhead cabinets and Loft columns with length, height, depth and notes. Bedrooms and wardrobes have a Loft column.',
      'Add extra box adds another column for any other unit in a kitchen, bedroom or wardrobe, with its own name and sizes.',
      'Design Studio can take a loft, overhead or extra box size straight from the site visit.',
    ],
  },
  {
    version: '1.14.0',
    date: '15 Dec 2026',
    title: 'Leads table, wardrobe configurator and pricing quotation',
    items: [
      'Leads opens as a table: leads count and value at the top, status filter, a coloured status you can change in the row, follow-up dates with a red mark when due, and call and WhatsApp buttons. The split view is one click away.',
      'Design Studio shows the design in the middle with Internal Configuration, Dimensions and Doors cards joined to it by lines. Shelves, rods, drawers, door type, layout, profile colour and filling show on the drawing. Undo, redo, turn, zoom, print and share are along the bottom. No prices.',
      'An open quotation shows as a Pricing Quotation: project and design IDs, customer, designer, dates and totals at the top, then one row per item with reference, picture, dimensions, finishes, accessories, quantity and prices. A toolbar has undo, redo, move, hide columns, discount, PDF, CSV and Excel.',
    ],
  },
  {
    version: '1.13.1',
    date: '15 Dec 2026',
    title: 'No prices in the design tools',
    items: [
      'The older kitchen, wardrobe and floor plan tools no longer show the estimated amount or the Generate quotation button. Prices are made in Quotations, from the design code.',
      'An admin can show them again in Settings, under Prices in the older design tools.',
    ],
  },
  {
    version: '1.13.0',
    date: '15 Dec 2026',
    title: 'Customer journey, as per the app specification',
    items: [
      'New side menu in journey order: Dashboard, Leads, Consultations, Site Visits, Design Studio, Code Generator, Quotations, Follow Ups, Projects, Clients, Reports, Settings. The older tools are under More tools.',
      'Leads opens on Lead Management: lead sources with counts, the lead list, and the full journey of the chosen lead, step by step.',
      'Design Studio has no prices. A design code (like CUB-2026-000123) is made only when you press Generate Design Code, and it never changes.',
      'Quotations are built separately from a design code, with versions, terms, payment milestones and a branded PDF.',
      'Follow Ups shows what is overdue, due today and coming up, with a full history of every lead.',
      'New top bar with search, + Create, alerts and help. The Dashboard opens on Lead Journey.',
    ],
  },
  {
    version: '1.12.2',
    date: '14 Dec 2026',
    title: 'Sales first in the menu',
    items: [
      'The side menu now shows Sales first, right after Dashboard, then Design, Operations and Setup.',
      'On the Dashboard, the tabs start with Sales, then Design studio.',
    ],
  },
  {
    version: '1.12.1',
    date: '14 Dec 2026',
    title: 'No more blank screens',
    items: [
      'If a screen fails, you now see what went wrong with Reload and Copy error buttons, instead of a blank page. The side menu stays, so you can open another screen.',
      'When the app was rebuilt while it was open, it reloads by itself to open the new version.',
      'Desktop app: it clears old copies of the screens every time it starts. F5 reloads, Ctrl+Shift+R clears saved data and reloads, F12 shows the error details, Ctrl+Shift+L opens the error log.',
    ],
  },
  {
    version: '1.12.0',
    date: '14 Dec 2026',
    title: 'Dashboard in separate tabs',
    items: [
      'The Dashboard has one tab for each area: Sales, Payments, Site projects, Procurement, Attendance, Communication and Design studio. Each tab shows only its own cards and table.',
      'What\'s new moved off the side menu to this small icon at the top right. A red dot shows after an update.',
    ],
  },
  {
    version: '1.11.0',
    date: '14 Dec 2026',
    title: 'Team chat with WhatsApp inbox, live attendance',
    items: [
      'Team chat (Operations menu): one chat per site project with @mentions and unread counts. The WhatsApp tab lists messages from leads; open the lead to reply.',
      'Attendance: check in and out with your place (office, site, client visit, home), add visits, and see today\'s team at a glance with present, absent, on leave and work from home.',
      'Admins can correct a person\'s day with the pencil. Full day is 9 hours; extra time shows as overtime.',
    ],
  },
  {
    version: '1.10.0',
    date: '14 Dec 2026',
    title: 'Payments dashboard, site projects and procurement',
    items: [
      'Payments (Operations menu): every client order from Billing & Invoices with project value, funds received, receivables, dues, expenses, paid out, vendor dues, cash and expected P&L. Tabs for Receivables, Payables, TDS and Approvals.',
      'Site projects: each confirmed order gets a summary with planned vs actual progress, milestones, cash flow, purchases, expenses, documents and team chat with @mentions.',
      'Procurement: purchase requests, orders with payment and delivery state, deliveries, inventory received and vendors. Team members raise requests; an admin approves them.',
    ],
  },
  {
    version: '1.9.1',
    date: '14 Dec 2026',
    title: 'Smaller What\'s new note, updates show at once',
    items: [
      'What\'s new is now this small note in the corner. Tap "See all changes" to read more.',
      'After an update the app shows the new screens straight away (it no longer keeps the old ones). In the desktop app, F5 or Ctrl+R reloads.',
      'The desktop app builds the new version by itself when the code was updated.',
    ],
  },
  {
    version: '1.9.0',
    date: '14 Dec 2026',
    title: 'Leads insight on the Dashboard',
    items: [
      'The Dashboard opens on Leads insight: total leads, converted, average conversion and dormant leads (no contact for 30 days or more).',
      'Teams: a table for each sales owner with leads assigned, converted (fresh within 30 days, or nurtured after), lost, junk, contacted and conversion rate. The Dormant leads tab lists who to call back.',
      'Lead analytics: leads by stage as a bar chart (number of projects or project value, sorted by stage or highest first) and where leads come from, for everyone or one sales owner. Export saves it all as a spreadsheet file.',
      'Filter by All time, Past 3 months, This month or your own dates.',
      'Goals: set a monthly conversion goal for each sales owner and watch the progress bars. Goals are kept on this computer.',
      'Your designer shortcuts, key numbers and recent projects are in the Design studio tab.',
    ],
  },
  {
    version: '1.8.0',
    date: '14 Dec 2026',
    title: 'Billing & invoices, easier lights and wardrobe moving',
    items: [
      'AI calling: a consent history for every lead, one-tap opt-out, a limit on calls at the same time, and the AI only quotes prices once you switch on "price approved".',
      'Billing & Invoices (Sales menu): payment schedule per order, an invoice with amount received, date and pending balance sent on WhatsApp or email, payment reminders, and a client agreement draft.',
      'Lights: tap a light once to add it, tap it again to take it out. Each light in the room is one short line; tap it to change how many, colour, power or wall.',
      'Wardrobe: after you place it, a Move bar sits under the 3D view with arrows (1" or 6"), Left, Middle and Right, and how far it is from each wall. The keyboard arrow keys move it too.',
      'A "How to move your wardrobe" card shows when you place a wardrobe. Tap ? on the Move bar to see it again.',
      'Wardrobe boxes are simpler: one card for the box you are on, with one-tap choices (Hanging, Shelves, Drawers + shelves, Hanging + drawers). Room and ceiling folds away.',
      'This "What\'s new" note shows once after every update. Open it again any time from the menu.',
    ],
  },
  {
    version: '1.7.0',
    date: '14 Dec 2026',
    title: 'Drag to move, fixed ceiling, AI follow-up',
    items: [
      'A new wardrobe opens on an empty room. Click a wardrobe to place it, then drag it along the wall.',
      'Click a box, then drag it to move it, in the kitchen and the wardrobe.',
      'The ceiling is fixed at 9\' 6". Turn on False ceiling to show it 5" lower.',
      'AI follow-up calls, WhatsApp and email messages, site updates and offers for customers.',
    ],
  },
];

export const APP_VERSION = RELEASES[0].version;
const KEY = 'tcs.whatsNew.seen';

function newer(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

export function seenVersion(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function markSeen(): void {
  try {
    localStorage.setItem(KEY, APP_VERSION);
  } catch {
    /* private mode */
  }
}

/** Releases the person hasn't seen yet (only the newest one on a first ever open). */
export function unseenReleases(): Release[] {
  const seen = seenVersion();
  if (!seen) return RELEASES.slice(0, 1);
  return RELEASES.filter((r) => newer(r.version, seen));
}
