# IHTCMS prototype — user guide

## Getting oriented

The left navigation opens each module. At the top-right, **Preview role** lets you see which modules and actions are intended for each church role. This is a design preview only: all demo records remain in the browser and the selector does not authenticate or protect real data.

The green **Demo workspace** notice is deliberate. The included names, contact details, transactions, programmes and sermons are fictional examples. Never enter confidential or real church data in this build.

## Common tasks

### Add or update a member

1. Open **Members** and choose **Add member**.
2. Enter the name and the details the person has agreed to share. Household linking is optional.
3. Save. To update an existing record, use its edit action. To preserve history, use **Archive** rather than deleting a member.
4. Pastors can open a profile and add or update a separate pastoral note in this prototype. In production, notes must stay in a separately protected data store.

### Capture attendance

1. Open **Attendance** and choose **New service record**.
2. Pick the service date and capture mode: **Headcount only** or **Member check-in**.
3. For a headcount, enter adult, child and visitor totals. For individual check-in, save the service and then mark members present in the check-in panel.
4. The displayed total updates as member check-ins change. Export a CSV when needed.

Headcount sessions do not identify individual attendees; a visitor count is an aggregate and should not be treated as a named visitor record.

### Add a programme item

1. Open **Programme** and choose **Add programme item**.
2. Add a title, date, time, venue, ministry, responsible person and description.
3. Use the month arrows and year selector to browse the calendar, or switch to list view.
4. A planned event can be marked completed or cancelled.

### Record income or expenses

1. Open **Finance** as the Treasurer or Super Admin preview role.
2. Choose **Add transaction**, select income/expense, date and category, then enter the amount and short description.
3. Optionally link a member when appropriate. The ledger supports basic summaries and CSV export only; it is not a full accounting system.

### Log a sermon

1. Open **Sermons** and choose **Log a sermon**.
2. Record the date, service time, speaker, title/theme, scripture references and a short outline.
3. Tags and a media URL are optional. Use the filters to revisit past messages.

### Follow up with a visitor

1. Open **Visitors** and add the details the guest agreed to share.
2. Update the follow-up status as contact progresses.
3. Choose **Welcome as member** only when the person is ready to be added to the member register. The prototype creates an active member record and links the conversion.

### Publish an announcement

Draft and publish an internal notice in **Announcements**. “Publish” only changes its state on the noticeboard; this version does not send SMS or email.

## Export and reset

- Member, attendance, finance and report pages offer CSV exports.
- **Settings → Reset demo data** restores the original sample records in this browser.
- Clearing browser storage also removes local demo edits. Export anything you want to retain.

## Role preview

| Preview role | Prototype access |
| --- | --- |
| Super Admin | All modules and management actions |
| Pastor / Leadership | Overview, members, attendance, programme, sermons, visitors, announcements and reports; can manage sermons/programmes and pastoral notes |
| Church Admin / Secretary | Members, attendance, programme, visitors, announcements and basic reports |
| Treasurer | Finance ledger and reports |
| Usher / Attendance | Attendance capture and check-in |
| Ministry Leader | Programme and announcements |
| Viewer | Read-only overview, programme, sermons, announcements and reports |

Production permissions must be enforced by the server and database, not by hiding buttons in a browser.
