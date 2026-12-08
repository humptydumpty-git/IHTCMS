# IHTCMS — user guide

## Production access

Open the SSO-protected Vercel deployment and sign in with the Supabase Auth account assigned to your church. Public self-sign-up is disabled. If your account is not provisioned, contact the church Super Admin; the current app does not invite users or grant church roles.

In production, records are read from and written to Supabase. Database row-level security—not a browser selector—enforces church membership, member/visitor permissions, finance restrictions, pastoral-note privacy and assigned usher services. The top-right **Role** selector only previews roles already assigned to your signed-in account. The Vercel deployment remains SSO-protected.

## Getting oriented in the local demo

The left navigation opens each module. At the top-right, **Preview role** lets you see which modules and actions are intended for each church role. This is a design preview only: demo records remain in the current browser and the selector does not authenticate or protect real data.

The green **Demo workspace** notice is deliberate. The included names, contact details, transactions, programmes and sermons are fictional examples. Never enter confidential or real church data in demo mode.

## Common tasks

### Add or update a member

1. Open **Members** and choose **Add member**.
2. Enter the name and the details the person has agreed to share. Household linking is optional.
3. Save. To update an existing record, use its edit action. To preserve history, use **Archive** rather than deleting a member.
4. Pastors and Super Admins can open a profile and add or update a pastoral note. In production, the note is stored separately from the member record and protected by database policy.

### Capture attendance

1. Open **Attendance** and choose **New service record**.
2. Pick the service date and capture mode: **Headcount only** or **Member check-in**.
3. For a headcount, enter adult, child and visitor totals. For individual check-in, save the service and then mark members present in the check-in panel.
4. The displayed total updates as member check-ins change. Export a CSV when needed.

In the live workspace, administrators choose a service template when creating a session. Super Admins/Admins can assign active Usher-role accounts to templates in **Service team assignments**; ushers can check in members only for their assigned services. Headcount sessions do not identify individual attendees; a visitor count is an aggregate and should not be treated as a named visitor record.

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
3. Choose **Welcome as member** only when the person is ready to be added to the member register. The live workspace runs conversion atomically and links the visitor record to a new active member; this action is restricted to Super Admins and Church Admins.

### Publish an announcement

Draft and publish an internal notice in **Announcements**. “Publish” only changes its state on the noticeboard; this version does not send SMS or email.

## Export and demo reset

- Member, attendance, finance and report pages offer CSV exports.
- **Settings → Reset demo data** is available only in local demo mode and restores the original fictional sample records in that browser.
- Clearing browser storage removes local demo edits. Production records are stored in Supabase; use the approved database backup and restore process rather than browser storage.

## Role access

In production, the selector only switches among roles already assigned to your signed-in account; PostgreSQL row-level security enforces the actual data boundary. The table below describes the expected module access:

| Role | Module access |
| --- | --- |
| Super Admin | All modules and management actions |
| Pastor / Leadership | Overview, members, attendance, programme, sermons, visitors, announcements and reports; can manage sermons/programmes and pastoral notes; month-level finance summary only |
| Church Admin / Secretary | Members, attendance, programme, visitors, announcements and reports; no pastoral-note or finance-ledger access |
| Treasurer | Finance ledger and reports; limited member-name lookup for transaction links |
| Usher / Attendance | Check-in only for assigned services; no broad member-register access |
| Ministry Leader | Programme items for assigned ministries and published announcements |
| Viewer | Read-only overview, programme, sermons, published announcements and reports |

Database row-level security is authoritative; hiding buttons is not a security boundary. The current app does not include user invitation or role-provisioning screens, so an authorized administrator must provision accounts and roles through a trusted workflow.
