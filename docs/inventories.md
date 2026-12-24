# Inventories

Implemented in `mobileNew`, accessible from the profile's Inventories entry and Menu → Mobile → Inventories.

## Roles

- Signed-in company users can view units for projects allowed by their existing project-access settings.
- Company administrators can create and edit units. Other users receive HTTP 403 on write endpoints.
- Seller IDs, final deal amount and price difference are omitted from employee API responses. Seller names are included only for inventory rows the employee is already permitted to see. They are not merely hidden in the UI.
- Booking Date and Sale Date appear to both roles.
- Expanded unit details show linked customer name/mobile for booked/sold units. Employee access to those units is restricted to their own seller login; Available and shared pending Hold units do not expose customer details. Request history includes the customer's name/mobile within the existing own-request/admin scope.
- For direct admin bookings, select the selling employee and then the assigned customer lead. The customer picker is company/project scoped. Customer names and phones are read from the linked CRM lead rather than copied into a free-text field.

## Behaviour

Property Type, Project and Status filters run on the server, with 25 units per page. Tap a unit to view Tower/Block, Floor, Unit Type, Area, Facing, BSP and Other Charges. The total is derived from BSP + Other Charges. Admin details show the selling employee, final deal amount and listed-price difference (positive is a discount; negative is a premium).

Booked units require a booking date, seller and deal amount. Sold Out units additionally require a sale date on or after booking. Amounts are non-negative with two decimal places. Unit identity is unique within company/project/tower; unit and tower identifiers are normalized to uppercase. Revision checks reject outdated simultaneous edits.

This inventory register is maintained by administrators. It does not automatically import the sample image or synchronize the separate CRM lead/booking lifecycle. A booking approval updates the inventory unit; it does not create an account booking/payment schedule. Timed hold expiry is not part of this implementation.

## Employee booking approval

- Available unit details include **Request Booking** for employees. The picker only returns their assigned leads (login ID or linked employee ID), limited to the selected project or leads without a project.
- Employees submit their lead, proposed deal amount and booking date. Their identity is taken from the session; client-supplied company/employee identifiers are ignored.
- Submission locks the unit row inside a database transaction, creates a Pending request and changes the unit to Hold. A unique partial index also prevents multiple Pending requests for a unit. Pending units cannot be directly edited, even by administrators.
- **My Requests** only returns the employee's own request history. Administrators use **Booking Requests** to review all requests, see seller/deal information and confirm Approve or Reject with an optional note.
- Approval checks lead ownership again and marks the unit Booked with the request's employee, amount and date. Rejection restores Available. Both clear the pending lock; reviewed requests cannot be reviewed again.
- Booked/Sold inventory units and their counts are restricted to the owning employee; administrators see all. Available/Hold units remain shared within project access, but a pending unit cannot accept another request. Pending request identities and proposed prices are not exposed to other employees.
- A stale client may still show an old Available button; the server returns 409 and the app refreshes rather than creating a duplicate request. Pull to refresh retrieves approval changes and locks from other sessions.

## API

- `GET /inventories/options`: permitted projects, property/status options, administrator seller picker.
- `GET /inventories/customer-leads?project_id=&seller_id=&keyword=&page=1`: administrator-only assigned customer picker.
- `GET /inventories?project_id=&property_type=&status=&page=1`: scoped unit list.
- `POST /inventories`: create a unit (administrator).
- `PATCH /inventories/:id`: update a unit, including its current `revision` (administrator).
- `GET /inventories/:id/booking-leads`: paginated/searchable assigned lead picker.
- `POST /inventories/:id/booking-requests`: submit a booking request.
- `GET /inventories/booking-requests`: paginated own history, or all company requests for admins.
- `POST /inventories/booking-requests/:id/review`: administrator approval/rejection.

## Deployment

No live database or APK has been updated by this implementation.

From `CRMBackend/backend`, with the intended deployment environment configured:

```sh
npm run migration:run
npm run build
```

Run all pending inventory migrations, including `2026102603000-InventoryCustomer.ts` for the customer lead link. It backfills approved inventory requests where unit, seller and booking date still match. Units that were entered manually without a linked customer are not guessed from names or phone numbers. Deploy/restart the backend using the project's normal deployment process, then release the updated mobile app. Do not enable production schema synchronization just for this feature.

## Validation

```sh
# backend
node node_modules/jest/bin/jest.js inventories.service.spec.ts inventory-booking.service.spec.ts --runInBand
node node_modules/typescript/bin/tsc -p tsconfig.build.json --noEmit --incremental false

# mobileNew
node node_modules/typescript/bin/tsc --noEmit
```

Tests cover employee response redaction, administrator details, tenant/project scope, mutation authorization, dates, money validation, duplicate units and stale edits. Device rendering and real-database migration execution remain deployment checks.

Mobile inventory rows use Flat No. | Side | Employee | Status. Employee names are available for the already-authorized inventory rows; seller IDs, final deal amounts and price differences remain administrator-only. The employee API resolves only seller IDs present in that page, scoped to the same company, and never exposes the full employee directory. Expanded details show the full selling employee name.

Each mobile inventory card shows Booking Date (DD/MM/YYYY) beside the project name below the main four columns, so it is visible without expanding the unit and does not squeeze the narrow-screen Employee/Status columns. Missing dates display a dash; the existing expanded Booking Date remains available.
