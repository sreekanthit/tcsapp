# Customer journey (Lead to Follow-up)

This follows "The Cubik Spaces Desktop App Specification". Every lead moves through seven
stages, in this order. Each stage has its own status, and every change is saved in the lead's
history (who, what and when).

| # | Stage | Screen | Statuses |
|---|-------|--------|----------|
| 1 | Lead Source | Leads | New, Assigned, Contacted, Qualified, Disqualified |
| 2 | Consultation | Consultations | Pending, Scheduled, Completed, Needs More Information |
| 3 | Site Visit | Site Visits | Not Scheduled, Scheduled, In Progress, Measurements Submitted |
| 4 | Office Discussion | Design Studio | Pending, Scheduled, In Progress, Design Reviewed, Customer Approval Pending |
| 5 | Generate Code | Code Generator | Not Generated, Generated, Superseded |
| 6 | Quotation | Quotations | Not Started, Draft, Shared, Revised, Accepted, Rejected |
| 7 | Follow Up | Follow Ups | Due, Completed, Reschedule, Won, Lost |

## Rules the app keeps

- A lead can't skip ahead. The app says what is missing (for example, rooms in the
  consultation, or sizes and a photo before measurements are submitted).
- Design Studio has **no prices**. Prices are only in Quotations.
- Saving a design never makes a code. The code (CUB-YYYY-NNNNNN) is made only by
  **Generate Design Code**, after the checklist passes. It is unique, it never changes, and a
  second click can't make a second code. A coded design version is locked; make a new version
  to change it, and generate a new code for that version.
- A quotation is always started from a generated code. Once shared it can't be edited; **Revise**
  makes a new version and keeps the old one on record. Totals are worked out on the server.
- Marking a lead Lost needs a reason. Reopening an earlier stage needs a reason (admin only).

## Where things are

- **Leads**: Lead Management. Left: lead sources with counts, tabs (All, New, In Progress,
  Closed), search and the lead list. Right: the chosen lead's header and stage pills, and the
  screen for the stage you pick.
- **Consultations, Site Visits, Design Studio, Code Generator**: the same screen, showing only
  leads at that stage.
- **Quotations**: start from a design code, edit items, terms and milestones, share, revise,
  mark accepted or rejected, and download the branded PDF.
- **Follow Ups**: overdue, today and upcoming (India time), log an activity, schedule the next
  follow-up, mark won or lost, and the team's recent activity.
- **More tools** (bottom of the side menu): the older design tools (kitchen, wardrobe, floor
  plans, full house), AI calling leads, calls, offers, the older design quotes and billing.

## Server

These screens need the company server, because leads are shared by the whole team. In demo
mode (no server) they show a note saying so.

The data lives in the tables added by the migration `20261215010000_customer_journey`. Existing
leads are carried over: each one gets a lead ID and starts at Lead Source.

API: everything is under `/api/journey/...` (leads, consultations, site visits, designs,
codes, quotations, follow-ups, activity, search, summary). New leads use `POST /api/leads`.
