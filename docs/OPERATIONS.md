# Operations: payments, site projects and procurement

All of these need the server (they do not run in the offline demo).

## Where the numbers come from

- **A site project** is a client order from Billing & Invoices.
- **Money in** is the order's payment schedule and the payments recorded in Billing.
  - Total receivables: instalments due by today. Receivable dues: that minus what was received.
- **Money out** is purchase orders (Procurement) and site expenses (on the project's Expenses tab).
  - Estimated expenses: all orders that are not cancelled, plus expenses.
  - Total payables: orders that were placed (ordered, accepted, processing, delivered), plus expenses.
  - Disbursed: what was paid. TDS is recorded with each vendor payment.
- **Cash** = received minus paid out. **Expected P&L** = project value minus estimated expenses.

## Purchase order flow

Request (team member) → Approved (admin) → Ordered → Order accepted → Processing → Delivered.
An admin's own new order starts as Approved. Cancelled orders do not count anywhere.

## Progress

Each project has a plan of steps with planned dates and a weight. Planned progress is how much
of the plan should be done by today; actual progress is the weight of steps marked Done.
