# Booking & KYC

## Entry points

- Dashboard > Success > Successful Leads: every success lead card has a Booking & KYC button that opens the workflow for that lead. It is absent from both the general lead quick actions and the Success entry form.
- Mobile menu: My Submissions / Approvals.
- Inventories: Request Booking selects a customer lead and opens the same workflow with the unit selected.

## Workflow

1. Customer and KYC: editable backend prefill, applicant photo, Aadhaar number/file, PAN number/file, co-applicants and additional documents.
2. Project: editable project/inventory prefill, separate unit type/number and carpet/super area, pricing and booking details.
3. Payments: multiple received payments and next-due entries. Amount in words and total price are calculated.
4. Review: save an incomplete draft or submit a complete application.

Draft/correction steps unlock sequentially from complete saved data: KYC, Project, Payment, then Review. Save & Next validates all required fields/uploads through the current step before saving and advancing. Save Draft still permits incomplete work, but does not unlock an incomplete section. Unsaved changes to an earlier section lock later tabs until saved. Reopening derives progress from saved data; submitted/final applications remain navigable for review.

Draft saves do not overwrite the lead, booking, inventory master or account records. Submission reserves the selected inventory unit as Hold. The employee cannot edit Submitted applications. Admin/Accounts can edit the proposed data, approve, request correction with a reason, or reject with a reason. Correction unlocks the employee form and retains the hold; rejection releases the hold. Revision checks prevent stale saves and repeated decisions.

Approval writes the corrected customer, confirmed booking, reviewed payments, verified KYC/document records and Booked inventory/customer/seller/date/deal in one database transaction. Inventory master field changes require the reviewer's explicit checkbox. Events record actors, revisions, decisions and snapshots. Ordinary booking paths also check the inventory hold.

Employees can access only their own submissions; reviewers are company scoped. Reviewer role names are admin, administrator, customer_admin, super_admin, accountant, accounts, accounts_department and account_department (spaces/hyphens normalized). Existing permission checks still apply to project selection.

Files are private authenticated downloads, not public URLs. Each file is at most 10 MB; PDF/JPEG/PNG/WebP contents are checked, photos require an image. Total retained files per application are limited to 60 MB. Replaced files remain available for audit.

Input controls accept letters/spaces (including Indian scripts) for names, at most 12 digits for Aadhaar and at most 10 mobile digits; completion requires exact lengths. Pasting +91 or a 12-digit 91-prefixed mobile strips the country code. PAN is automatically uppercased. Backend completion validation enforces the same constraints.

Alternate Mobile is optional; when filled it follows the same 10-digit/+91 rules. DOB opens a calendar with searchable year/month selectors and disabled future dates, saving a local YYYY-MM-DD date without timezone shifts. This also applies to co-applicants.

Preview opens images within the app and PDFs in the web browser's embedded viewer. Android PDFs use the private on-device PdfRenderer module, with page navigation and temporary cache cleanup. The `with-kyc-preview` Expo plugin registers this module during Android prebuild, so Android PDF preview needs a new native APK; it will not work in an older APK or Expo Go. No public document viewer is used. iOS PDF preview is not implemented. Native PDF compilation/device validation still needs a Gradle-enabled environment.

## Rollout and limits

Next Due Date uses the same calendar with future dates enabled, including future years in the year selector. Payment Stage is a dropdown: Token Money, Booking Amount, Down Payment, Installment, On Agreement, On Possession, Balance Payment and Other. Older saved custom stages remain visible/selectable. Received Payment Date and DOB still disable future dates.

Payment Date uses a calendar (received payments cannot use future dates). Payment Type offers Token Money, Booking Amount, Down Payment, Installment, Balance Payment and Other; Other requires its description. Existing custom payment types remain readable/selectable. Immediately below Payment Mode, the form displays the relevant reference: UPI transaction/UTR, bank-transfer UTR, cheque number, card transaction reference, optional cash receipt number, or Other payment reference. Bank is required for UPI/bank transfer/cheque and optional for card/Other; cash hides it. Changing mode clears the previous mode's reference/bank fields.

Each payment supports one optional private proof attachment (PDF/JPEG/PNG/WebP, up to 10 MB; the shared 60 MB application limit still applies), with Upload/Replace/Preview. Files use the stable payment ID, cannot target another submission's payment, and obey draft/reviewer editing and tenant access rules. Replaced proofs remain archived. Approval carries proofs for retained payments into the verified booking documents, with the Payment number in the document name; proof for a removed payment is excluded. These use the existing private file tables, so no new schema migration is needed.

Generic Success/inventory area now prefills Carpet Area; Super Area uses only its separately saved value. Parking is Bike, Car or No. Other Charges is an itemized name/amount form (up to 30 entries); the backend calculates their sum. Total Price = BSP + Other Charges. Discount can be an INR amount or a percentage of the complete Total Price. Calculated Final Deal = Total Price - Discount, rounded to two decimals. Final Deal can instead use Saved Booking Value, shown separately, or an explicit manually entered amount. Saved booking value is the default when available, so inventory master pricing cannot silently replace it. Charge breakdowns and pricing selection persist with the KYC JSON and approval records; these additions need no extra database columns. Older drafts can use Re-fill Project to replace previous area/pricing defaults, then verify the separate Super Area and parking choice before saving.

Apply backend migration `2026102700000-BookingKycWorkflow` after the existing inventory migrations, using `npm run migration:run` against the intended database. Build/restart the backend and release the updated mobileNew client together. No live migration, deployment or APK build is performed by this source change.

This flow creates initial bookings. Approval refuses a lead with an existing confirmed booking instead of silently replacing its financial records. Legacy inventory requests remain visible separately. Existing manual Account/booking permissions are unchanged; this approval workflow governs submissions created here. Aadhaar/PAN checks validate format and uploaded evidence; government identity verification is not integrated. Recorded payments do not automatically generate receipts.

Before release, test with employee and Accounts/Admin logins: draft/resume, all document uploads/downloads, co-applicants, correction/resubmission, rejection/release, approval/account records, duplicate unit attempts and company isolation. Run migrations on a backed-up staging database before production. Native keyboard/file-picker behavior still needs device verification.

Project prefill uses the latest confirmed booking or saved Success lead date/unit/deal, then the unique matching company/project inventory unit for tower, floor, area and BSP/charges. Saved deal value stays separate from inventory master pricing. Multiple-tower matches are left for explicit selection; unavailable units are never auto-reserved. Draft reopening fills missing/unmodified imported fields. Re-fill Project from Success / Inventory explicitly replaces Project fields after confirmation, retaining KYC and payments. Submitted/correction/final data are not automatically refreshed. Existing confirmed bookings still require the separate existing-booking workflow; prefill does not remove the duplicate-booking protection.

## Additional payments after approval

Successful Leads cards show Booking & KYC and Add Payment side by side. Approval status is checked in batches from the API; Add Payment remains disabled until the latest Booking & KYC is Approved and its confirmed booking is active. Booking & KYC then reopens the approved record read-only.

Add Payment creates/resumes one separate active payment-only request per lead. Customer/KYC, project, final deal value, unit and existing approved payments cannot be edited through this request (enforced server-side, including forged payloads). Only new payment entries, remarks and private payment proofs are editable. Draft, Submitted, Correction Required, Approved and Rejected states use the same My Submissions / Approval Requests list, labeled Add Payment. Pending/returned/rejected payments do not alter the original approved totals or inventory. Approving again is blocked; duplicate non-cash references within the request or already recorded on that booking are rejected. Total approved receipts cannot exceed the current approved deal value.

At initial KYC approval and every subsequent payment approval, inventory is synchronized using paid ledger entries only: below 10% of final deal = Hold; 10% to below 20% = Booked; 20% or more = Sold Out. These classifications do not mean full payment; outstanding balance remains separate. Missing inventory is created using the approved project/unit data and uniqueness checks. Existing units must belong to the same booking. Sale date is set on crossing the Sold Out threshold. Status changes and approving actors are audited. No mass backfill of old inventory statuses is performed. Scheduled DUE entries remain planning records; the request does not reconcile specific installment schedules automatically.

Apply migration BookingKycAdditionalPayments2026102800000 after the base BookingKycWorkflow migration, then build/restart the backend and update the client together. It adds request kind and parent submission link to the existing submission table. The active-lead constraint prevents overlapping active drafts; payments use row locks on the approved parent/booking during approval. The additive migration was applied to the local localhost database only; remote server/APK release remains separate.

Validation: focused regression tests and a real local PostgreSQL rollback check (node scripts/verify-kyc-add-payment.cjs from backend after build). The rollback check creates synthetic lead/unit/booking/request records inside a transaction, exercises proof upload and successive 10%/20% approvals, rejects repeat decisions and rolls back all test records.
