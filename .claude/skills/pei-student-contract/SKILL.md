---
name: pei-student-contract
description: 'Issue, sign, file and resend a Standard PEI-Student Contract (v4.1 + Form 12) on a PEI website/LMS built like ai-pei (Tertiary Infotech Academy): register the student, enrol them in the class, draft and check the contract, release a private no-login signing link with a QR code and a WhatsApp message, then confirm the countersigned PDF reached Google Drive and the student''s email, and re-print or resend it. Use for "create a student contract for <name>", "register him as student", "send me the link / QR", "has he signed", "resend the signed contract", or any change to the contract''s look or wording. PEI registration itself is pei-application.'
---

# PEI-Student Contract: issue, sign, file, resend

The contract is the regulator's **Standard PEI-Student Contract Version 4.1** (SWDA industry advisory of 14 Jul 2026: in force from 1 July 2026, "adopt with immediate effect"; template on TPGateway, `annex-8a--standard-pei-student-contract-v4-1-1jul2026.docx`) plus **Form 12**. Its wording and layout are SWDA's: only the Schedule fields are ours to fill. Follow the **current** SWDA template, never the PEI's older approved sample: the sample carried v3-era wording (cooling-off "Seven (7) working days", Refund Event notice "Seven (7) working days", no "*" on Schedule B's options) where v4.x says ten (10) calendar days, three (3) working days and "* Delete as appropriate by striking through." v4.1 changed v4.0 only by SSG → SWDA ("Skills and Workforce Development Agency ... Act 2026") and the header version. When SWDA issues a new version, update `ContractDocument.tsx`, the PDF header in `contract-pdf.ts`, and `reference/` + the checker's `TEMPLATE` together. In ai-pei it is rendered by `src/components/portal/ContractDocument.tsx`, stored in `student_contracts` (draft → sent → signed, or void), and signed through `signContract()` in `src/lib/contract-sign.ts`.

## 1. Who and what

- **Teachers are the PEI's registered teachers only** (for Tertiary Infotech Academy: Dr Alfred Ang and Dr Siraj). Trainers from the group's training company (ai-lms-tms, ai-mms, ACTA/ACLP trainers) join as **students**: role `student` only, a `student` place in the class, never `teacher`, even when the owner writes "register him as trainer".
- **Name and ID**: the legal name and full NRIC/FIN/passport number from an ID document or a certificate (IAL/ACLP). If the trainer folder lacks it, ai-lms-tms `trainer_profile.nric` (also `learner_profile`, `learner_signature`, `trainer_assessor_signature`) is a lookup source: read-only, through that project's documented admin SSH tunnel, values masked in output, all records must agree, and the check letter must validate. Never guess an ID. No full ID on file → keep the contract a **draft** and ask the owner, with a ready message to forward.
- **Email**: the address the person uses now (recent mail, current registrations), not the one on an old resume. The sign-in code and the signed PDF go there.
- **Never** print a full ID number in chat, logs or skill files.

## 2. Register and draft

1. Confirm the class: Course Run ID `<Course Code>-<MM>-<YYYY>`, real dates, sessions skip gazetted public holidays.
2. Create the user (random password hash, roles `["student"]`, legacy `role` via `legacyRoleFor`), `id_type`, `id_number`, phone; add `class_members {role:"student", status:"enrolled"}`.
3. `ensureContract(classId, userId, adminId)`, then set Schedule B to what the owner agreed and the website publishes (instalment amounts, triggers and calendar dates).
4. `contractWarnings()` must be empty. Compare field by field with an earlier contract in the same class: only `studentName` and `studentId` may differ.
5. `syncClassCalendar(classId, origin)` so the new member is on the class calendar.

Production DB access, ai-pei: SSH tunnel to the app container's DB host (resolve it with `getent ahostsv4` inside the container: IPv6 fails), secrets read into shell variables only, a temporary `scripts/_s.ts` run with `npx tsx` and deleted afterwards. Run `unset NODE_ENV` first.

## 3. Release and hand over

- Set `status:"sent", sentAt:new Date()` (or "Release" on `/admin/enrolments/<id>`). The private link is `origin + contractSignPath(contract)`: no login, 14 days, closes once signed, stops on void or a fresh release.
- Make a QR of the link (`qrcode` `toFile`, width 900, margin 3) in `~/Downloads/Student-Contract-Signing-QR-<Name>.png`; decode it back and compare.
- Open the link **signed out on a phone-sized screen** (390×844): name, ID, Course Run ID, payment dates and the signature canvas must show.
- Open the reply with the link, the QR file and a short WhatsApp message (course, dates, fee and due dates, "sign with your finger at the bottom, no login", "do not share", "the signed PDF will be emailed"). Warn that whoever holds the link sees the ID number and can sign.

## 4. After the student signs (automatic)

`signContract()` freezes the contract, adds the Principal's countersignature (Company Settings `principal_*`), then `deliverSignedContract()` in `after()`:
print the contract page to PDF (headless Chromium), file it in Drive `35 Tertiary PEI Projects/<course>/<start date>-<teachers>/Student Contracts/<contract no> - <name> - signed <date>.pdf` (sales@ OAuth token), and email it to the student, cc angch@ and tansc@tertiaryinfotech.com. Nothing is kept on the VPS.

**Verify a signing** (do all four):
1. Server log: `[contracts] <no> filed in Google Drive` and `emailed with PDF (<bytes>)` (`docker logs --since 72h <app>`).
2. DB: `status='signed'`, `signed_at`, `data->>'signedPdfUrl'`.
3. Drive: the file's parent is `Student Contracts`, whose parent is the class folder; private.
4. Gmail: `"<contract no>"` shows To the student, Cc both addresses, PDF attached. Look at the signature page itself (render `/contract-view/<id>/<contractViewToken(id)>`): both signatures present.

Read the student's reply against Schedule B: a student who restates the due dates differently gets a correction from the owner, never a silent change to a signed contract.

## 5. Format rule: follow the current template (v4.1) exactly

The signature page must be, and only be:

```
The parties hereby acknowledge and agree to the terms stated in this Contract.
SIGNED by the PEI
[signature]
Authorised Signatory of the PEI
Name: <name>
Date: <date>
SIGNED by the Contracting Party
[signature]
Name of Contracting Party: <name>
Date: <date>
```

"Name of Contracting Party" is the regulator's label: never "Name of Student". No "Designation" line, no "Signed electronically ..." note, no logo or footer text the template lacks. A signed copy must look like the unsigned page plus the two signatures and dates. Check before any release or after any change to `ContractDocument.tsx`:

```bash
python3 ~/.claude/skills/pei-student-contract/scripts/check_signature_block.py <contract page URL or saved HTML>
```

It exits 1 on any extra or missing line. Run it on a **signed** contract's page (`/contract-view/<id>/<contractViewToken(id)>`): an unsigned page hides lines that appear only after signing, so passing there proves nothing. The source of truth is the regulator's template: `reference/pei_student_contract_v4_1_template.txt` (the v4.1 docx rendered by LibreOffice, then `pdftotext -layout`; v4.0 kept for history).

Then check the whole printed PDF, word by word, against v4.1 and Form 12:

```bash
python3 ~/.claude/skills/pei-student-contract/scripts/check_contract_v4.py <contract.pdf> [--all]
```

It fails on a missing template heading or fixed line, a missing header "Standard PEI-Student Contract Version 4.1" or "N of M" on any contract page, Form 12 not alone on the last sheet, and lines the template lacks (Designation, "Signed electronically", "Contract no.", "Name of Student:", SSG, v4.0, the v3 cooling-off wording). It then prints every word difference in clauses 1-4, the Schedule B notes, the Schedule D/E headings, the signature page and Form 12: each must be a filled blank (names, ID, dates, fees, `[7]` in clause 2.5), never changed regulator wording. The Form 12 reference is an OCR of SWDA's scan, so expect small OCR noise there.

## 6. Re-print and resend a signed contract

When asked to "send the signed copy", first check whether the automatic delivery already did (app log `[contracts] <contract no> filed in Google Drive` / `emailed with PDF`, or sales@'s Sent folder): signing sends it at once. If it went, report when and to whom instead of sending a duplicate; resend only after a fix or if the student did not receive it.

After a format fix is deployed, re-run delivery for that contract: `deliverSignedContract(id, "https://<site>")` from a temporary tsx script with the production DB tunnel, the production `AUTH_SECRET` and `CONTRACT_RENDER_ORIGIN=https://<site>` (Chromium prints the public page). First confirm the deploy succeeded (Coolify `application_deployment_queues.status = finished` for the commit; a failed build silently keeps the old version live, often a Google Fonts fetch flake, retried by the next push) and that the checker passes on that contract's signed page. It replaces the Drive file of the same name and emails the student again with the cc. Confirm with the four checks above; tell the owner the student received a second email.
