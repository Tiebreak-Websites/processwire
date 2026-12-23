# Inbox

Every form a website's visitors send, in one place per website, with a contact per email address,
a priority and an activity log. An inbox, not a CRM: no deals, no pipelines. A website module
(`site/AGENTS.md` → "Website modules"), installed by `site/RockMigrations/afterData.php`.

```
{website}/inbox/        template inbox: settings (json_data); delete or unpublish it to turn the inbox off
  submissions/          template inbox_submissions, newest first
    {submission}        template inbox_submission; its activities below it (PageActivity)
  contacts/             template inbox_contacts
    {contact}           template contact (Multisite's, shared with other modules)
```

The network's contact form (`POST /api/network/submit-contact-form/`) saves here first, then sends its
email. The CMS app's screens are `cms/src/modules/inbox/`: Dashboard, Submissions, Contacts, Settings.

## Submit a form

From an endpoint, after it validated the form and before it does anything else (sends its email):

```php
if($modules->isInstalled('Inbox')) {
	$submission = $modules->get('Inbox')->submit($website, [
		'form' => 'contact',
		'name' => $data['name'],
		'email' => $data['email'],
		'message' => $data['message'],
		'page' => $data['page'] ?? '',
		'data' => $data,
	]);
}
```

- Returns the submission's page, or `null` when the website has no published inbox (`isOn($website)`).
- Calling it is the opt-in: there is no request parameter for it.
- Values: `form`, `name`, `email`, `phone`, `company`, `message`, `page`, `referrer`, `language`, `data`
  (all optional, but not all empty: that throws a `WireException`, 422). Too long values are
  cut, an invalid email is left out: nothing is refused for them, so keep the raw form in `data`.
- Never pass an IP address or a honeypot field in `data`.
- Inbox has no rate limit and no spam check: the endpoint's job.

## A submission

Fields: `title` (name, else the email), `email`, `phone`, `company`, `message`, `contact`, `form_name`,
`source_url`, `submission_status` (`new`, `done`, `spam`), `priority` (`high`, `normal`, `low`), and
`json_data`:

```json
{ "data": { "budget": "5000" },
  "source": { "referrer": "https://…", "language": "es", "campaign": { "source": "newsletter" } },
  "priority": { "score": 4, "reasons": ["Business email", "Phone number", "Company"] } }
```

`campaign` is read from the page address's `utm_…` parameters. `source_url` is an http(s) address or a
path; anything else is dropped. The texts are what a stranger typed: escape them.

**Priority** (`priority($fields)`): business email 2 points (not Gmail, Outlook…: `Inbox::freeEmail`);
phone number, company and a message of 40 characters or more 1 each. High from 4, normal from 2.
It can be changed by hand; `json_data.priority` keeps how it was worked out.

**Contact** (`contact($website, $email)`): one per email address and website; without a valid email
there is none. A new submission only fills a contact's blank fields: anyone can type anyone's
address in a form.

**Activity:** "Received", "Status changed to Done", "Priority changed to High"; notes with
`$modules->get('PageActivity')->add($submission, 'Called back')`.

## Endpoints (`api/`)

For the CMS app, logged in: `/api/inbox/{site}/…`. 404 for a website that isn't the user's or has no
inbox. Reads are in `classes/InboxCms.php` (`$inbox->cms()`), which doesn't check access except in
`website($name, $admin)`.

| Endpoint | | Who |
|---|---|---|
| `GET /` | Counts, who to answer first, the latest submissions | users |
| `GET /submissions/` | 25 per page; `status`, `priority`, `form`, `contact`, `q`, `page` | users |
| `GET /submissions/{id}/` | One, with the sent data, contact and activities | users |
| `POST /submissions/{id}/notes/` | `{ text }` | users |
| `DELETE /submissions/{id}/` | For good, with its activities | admins |
| `GET /contacts/` | 25 per page, with their number of submissions; `q`, `page` | users |
| `POST /person/find/`, `/person/erase/` | `{ email }`, erase also `{ mentions }` (Privacy below) | admins |
| `POST /delete-spam/` | One batch: repeat while `left` isn't 0 | admins |
| `GET /export/submissions/`, `/export/contacts/` | CSV; cells that a spreadsheet would run as a formula start with `'` | admins |

Status, priority and contacts are saved through JsonApi (`PATCH /api/pw/pages/{id}/`), which records
the activity.

**Selectors:** `submission_status!=spam` also finds spam: use `submission_status=new|done`. A field that is
both searched and joined (`findJoin()`) comes back blank where another field matched: find the IDs first
(`InboxCms::load()`).

## Settings (per website)

| Setting | |
|---|---|
| `notify` | Email the recipients about every new submission: its form, priority and a link, nothing the visitor wrote. Off by default |
| `recipients` | Addresses, comma-separated; needed when `notify` is on. One email each |


A form's endpoint may also email the website's `contact_email`: an address in both gets two emails.

## Privacy

```php
$privacy = $modules->get('Inbox')->privacy();
$found = $privacy->find($website, 'ana@example.com');   // contact, submissions, mentions
$report = $privacy->erase($website, 'ana@example.com'); // { contacts, submissions, mentions }
```

- **Find:** the contact, its submissions and those sent with the address, and `mentions`: other
  people's submissions and contacts with the address in a text, the sent data or a note.
- **Erase** deletes the contact and submissions for good, with their activities. Mentions are only
  counted, unless the third argument is `true`: check them first. One website at a time. It doesn't
  check access: the caller does (website admins).
- **Spam:** `$privacy->deleteSpam($website)` deletes the website's spam for good, 50 per call, and returns
  `{ submissions, contacts, left }`: repeat it while `left` isn't 0. Contacts left without submissions
  go too, unless someone edited them by hand.
- **Nothing is deleted on a schedule:** submissions stay until someone deletes them.
- **Snapshots** never hold the inbox, its settings included, and a restore leaves it as it is:
  new submissions stay, erased ones don't come back (`websiteModule()` `'snapshots' => false`).
- **Database backups** do hold submissions: an erased person is in them until they expire.
- **Never public:** nothing of it is in the public website API, and saves don't clear that API's cache
  (`'publicApi' => false`).
- **Logs:** the contact form's log has a message's text only when it could be neither saved nor emailed;
  erasing doesn't reach that log.
- **IP addresses** are never stored by Inbox.

## Access

| | Editors | Website admins | Superusers |
|---|---|---|---|
| Read submissions and contacts of their websites | yes | yes | all |
| Change status and priority | yes | yes | yes |
| Change contacts | no | yes | yes |
| Add notes | yes | yes | yes |
| Delete, erase, export, change settings | no | yes | yes |
| Change what a visitor sent | no | no | yes |

Guests see nothing. Nobody adds a submission by hand (`submit()` only). Nothing goes to the trash:
submissions and contacts are deleted for good. A submission always has activities, so JsonApi's
permanent delete answers 409 for it: use `DELETE /api/inbox/{site}/submissions/{id}/`, or
`$pages->delete($submission)`.
