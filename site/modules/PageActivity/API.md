# PageActivity

An activity log on pages: what was done, when and by whom, and notes. Each entry is a
`page_activity` page below the page it is about, so it follows that page: its access, the trash,
and deleting the page deletes its activities. Not autoloaded (its hooks are files, attached while
it is installed); installed on every environment by `site/RockMigrations/afterData.php`.

No endpoints or CMS screen of its own: a module that uses it returns `all()` from its own API, and
shows it with the CMS app's `ActivityLog` (`cms/src/components/activity-log.tsx`).

## Turn it on for a template

Name `page_activity` in the template's `childTemplates` (migration file):

```php
'childTemplates' => ['page_activity'],
```

A template that allows any child (empty `childTemplates`) has no activities. In a website, the
website module's `children` must allow it too (`websiteModule()`):
`'inbox_submission' => ['page_activity']`.

## Recorded by hooks

`hooks/record.php` records these for every page with activities, however they are done (admin, CMS
app, API, PHP):

| Type | Text |
|---|---|
| `created` | Created |
| `changed` | Changed: Title, Summary (labels of the changed fields, never their values) |
| `published`, `unpublished` | Published, Unpublished |
| `trashed`, `restored` | Moved to the trash, Restored from the trash |

A save that changes no field records nothing. A failure to record is logged and never stops the save.

To word an entry another way, or leave it out (empty string), hook `PageActivity::describe()` in
a hook file of the module that owns the template:

```php
return [
	'hook' => 'PageActivity::describe',
	'handler' => function (HookEvent $event) {
		[$page, $type, $changes] = $event->arguments();
		if($page->template->name !== 'inbox_submission' || $type !== 'changed') return;
		if($changes === ['json_data']) $event->return = ''; // not worth an entry
	},
];
```

## By hand

```php
/** @var PageActivity $activity */
$activity = $modules->get('PageActivity');
$activity->add($page, 'Called back, no answer');        // type `note`
$activity->add($page, 'Exported', 'exported');          // a type of your own
$activity->all($page, 20);                              // newest first; limit, start
$activity->count($page);
$activity->supports($page);                             // may the page have activities?
```

- `add()` doesn't check access: the caller decides who may. It throws a `WireException` when the
  page can't have activities, or the text is empty or over 5000 characters.
- `add()` and `all()` return `{ id, type, text, created, createdBy }`. `text` is plain text, not
  entity encoded: escape it in HTML. `createdBy` is a user name, null for a guest.

## Rules

- **Never changed:** saving another text or type throws, for everyone.
- **Only this module makes them:** `page_activity` can't be added in the admin or through JsonApi.
- **Superusers only** may open, trash or delete a single entry.
- **No personal data** in recorded texts: "Email changed", never the address.
- **Deleting:** `$pages->delete($page)` takes the activities along when they are its only
  children. With other children ProcessWire still refuses, unless the delete is recursive.
  JsonApi's permanent delete answers 409 for a page with any children, activities included.
- **Uninstalling** deletes every activity.
