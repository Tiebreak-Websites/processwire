#!/usr/bin/env bash
# Smoke test of the public website API (site/modules/Multisite/api/_/[website]/, site/modules/Multisite/classes/WebsiteApi.php).
#
#   .agents/skills/processwire-cms-api/scripts/website-api-smoke-test.sh https://processwire.ddev.site [website]
#
# Creates temporary pages in the website (zz-api-test-*: a hidden page, an unpublished page,
# a hidden collection item, a data table and a hidden one), then checks: the index and its
# links (every linked endpoint answers), the menus, collections, globals and documents lists, data tables (in
# the requested language, turned off by unpublishing the website's data-tables page), hidden content (only in development
# with ?env=dev or an Env: dev header), unpublished content (never), ?lang, languages
# (blank values follow the fields' Blank behavior, blocks' "Show in", pages inactive in a
# language) and 404s.
# Cleanup always runs. Exit code 1 on any failure. Default website: example.
set -uo pipefail

BASE="${1:?Usage: $0 BASE_URL [website]}"; BASE="${BASE%/}"
SITE="${2:-example}"
API="$BASE/api/$SITE"
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
PW="$ROOT/.agents/skills/processwire-agenttools/scripts/pw-at.sh"
TMP="$(mktemp -d)"
FAIL=0

pw() { (cd "$ROOT" && printf '%s' "$1" | bash "$PW" stdin); }
ok()  { echo "  ok    $1"; }
bad() { echo "  FAIL  $1"; FAIL=1; }
# get <path> [curl args…]: status code; the body goes to $TMP/body
get() { local p="$1"; shift; curl -sk -o "$TMP/body" -w '%{http_code}' "$@" "$API$p"; }
status() { [[ "$2" == "$3" ]] && ok "$1 ($3)" || bad "$1: expected $2, got $3 $(head -c 200 "$TMP/body")"; }
# check <label> <python expression on d (response JSON)>
check() { python3 - "$TMP/body" "$2" <<'PY' && ok "$1" || bad "$1"
import json, sys
d = json.load(open(sys.argv[1]))
try:
    result = eval(sys.argv[2])
except Exception as e:
    print('   ', type(e).__name__, e); sys.exit(1)
if not result:
    print('    got:', json.dumps(d)[:400]); sys.exit(1)
PY
}

cleanup() {
	# Data tables turned back on, in case a check stopped while they were off
	pw "\$c = \$pages->get('parent=1, template=website, name=$SITE')->container('data-tables'); if(\$c->id && \$c->isUnpublished()) { \$c->removeStatus(Page::statusUnpublished); \$c->save(); }" >/dev/null
	pw "foreach(\$pages->find('name^=zz-api-test-, include=all') as \$p) \$pages->delete(\$p, true); echo 'Cleanup done';"
	echo
	rm -rf "$TMP"
}
trap cleanup EXIT

echo "== Fixtures"
OUT="$(pw "
\$w = \$pages->get('parent=1, template=website, name=$SITE');
if(!\$w->id) { echo 'ERROR no website $SITE'; return; }
\$parent = \$w->container('pages');
\$tpl = \$w->pageTemplates()[0];
\$mk = function(\$parent, \$tpl, \$name, \$status) use (\$pages) {
	\$p = \$pages->get(\"parent=\$parent, name=\$name, include=all\");
	if(!\$p->id) { \$p = \$pages->newPage(['template' => \$tpl, 'parent' => \$parent, 'name' => \$name, 'title' => \$name]); }
	\$p->of(false); \$p->status = \$status; \$p->save(); return \$p;
};
\$hidden = \$mk(\$parent, \$tpl, 'zz-api-test-hidden', Page::statusHidden);
\$unpub = \$mk(\$parent, \$tpl, 'zz-api-test-unpublished', Page::statusUnpublished);
\$item = 0;
foreach(\$w->container('collections')->children('include=all') as \$c) {
	if(\$c instanceof CollectionPage && !array_filter(\$c->schema()['fields'], fn(\$f) => !empty(\$f['required']))) { \$item = \$mk(\$c, 'collection_item', 'zz-api-test-item', Page::statusHidden); \$col = \$c->name; break; }
}
echo json_encode(['env' => \$config->env, 'hidden' => \$hidden->id, 'unpublished' => \$unpub->id, 'collection' => \$item ? \$col : null]);
")"
echo "$OUT" | grep -q '^{' || { bad "fixtures: $OUT"; exit 1; }
read -r ENV HIDDEN UNPUB COL < <(python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print(d["env"], d["hidden"], d["unpublished"], d["collection"] or "")' "$OUT")
ok "hidden page $HIDDEN, unpublished page $UNPUB, collection ${COL:-none} (APP_ENV=$ENV)"
DEV=$([[ "$ENV" == "development" ]] && echo 200 || echo 404)

echo "== Index and endpoints"
status "GET /api/$SITE/" 200 "$(get /)"
check "website fields, then links in order" "list(d)[:12] == ['name', 'title', 'url', 'language', 'languages', 'settings', 'pages', 'documents', 'menus', 'collections', 'globals', 'blocks'] and d['name'] == '$SITE'"
check "links are full URLs of the endpoints" "all(d[k].startswith('http') and d[k].endswith('/api/$SITE/' + k + '/') for k in ['pages', 'documents', 'menus', 'collections', 'globals', 'blocks'])"
check "route and common aren't linked" "'route' not in d and 'common' not in d"
python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); [print(v) for k, v in d.items() if k not in ("url",) and isinstance(v, str) and v.startswith("http") and "/api/" in v]' "$TMP/body" > "$TMP/links"
while read -r url; do status "linked endpoint $url" 200 "$(curl -sk -o "$TMP/body" -w '%{http_code}' "$url")"; done < "$TMP/links"
get "/?env=dev" >/dev/null
if [[ "$ENV" == "development" ]]; then check "links keep ?env=dev" "d['pages'].endswith('?env=dev')"; fi

echo "== Menus, collections, globals and documents"
status "GET menus/" 200 "$(get /menus/)"
python3 -c 'import json,sys; [print(i["api"]) for i in json.load(open(sys.argv[1]))["items"]]' "$TMP/body" > "$TMP/menus"
while read -r url; do status "menu $url" 200 "$(curl -sk -o "$TMP/body" -w '%{http_code}' "$url")"; done < "$TMP/menus"
status "GET collections/" 200 "$(get /collections/)"
check "collections have name, title, api" "all({'name', 'title', 'api'} <= set(c) for c in d['items'])"
python3 -c 'import json,sys; [print(i["api"]) for i in json.load(open(sys.argv[1]))["items"]]' "$TMP/body" > "$TMP/cols"
while read -r url; do status "collection $url" 200 "$(curl -sk -o "$TMP/body" -w '%{http_code}' "$url")"; done < "$TMP/cols"
status "GET globals/" 200 "$(get /globals/)"
check "globals have name, title, data (no schema)" "all({'name', 'title', 'data'} <= set(g) and 'schema' not in g and isinstance(g['data'], dict) for g in d['items'])"
python3 -c 'import json,sys; [print(i["name"]) for i in json.load(open(sys.argv[1]))["items"]]' "$TMP/body" > "$TMP/globals"
while read -r name; do status "global $name" 200 "$(get "/globals/$name/")"; done < "$TMP/globals"

echo "== Schemas only with ?schema=1"
status "GET globals/?schema=1" 200 "$(get "/globals/?schema=1")"
check "globals with their schema" "all(isinstance(g.get('schema', {}).get('fields'), list) for g in d['items'])"
status "GET blocks/" 200 "$(get /blocks/)"
check "block types: name, title (no schema)" "all({'name', 'title'} <= set(t) and 'schema' not in t for t in d['items'])"
status "GET blocks/?schema=1" 200 "$(get "/blocks/?schema=1")"
check "block types with their schema" "all(isinstance(t.get('schema', {}).get('fields'), list) for t in d['items'])"
status "GET pages/?path=/" 200 "$(get "/pages/?path=/")"
check "page: seo, data, blocks, published; no fields or schema; data without blocks and seo" "{'seo', 'data', 'blocks', 'published'} <= set(d) and 'fields' not in d and 'schema' not in d and not {'blocks', 'seo', 'title'} & set(d['data']) and all('schema' not in b for b in d['blocks'])"
status "GET pages/?path=/&schema=1" 200 "$(get "/pages/?path=/&schema=1")"
check "page with schema (its fields, each block's); its api keeps schema=1" "isinstance(d['schema'].get('fields'), list) and all(isinstance(b['schema'].get('fields'), list) for b in d['blocks']) and 'schema=1' in d['api']"
if [[ -n "$(head -c 1 "$TMP/cols")" ]]; then
	URL="$(head -n 1 "$TMP/cols")"
	status "collection items" 200 "$(curl -sk -o "$TMP/body" -w '%{http_code}' "$URL")"
	check "items hold data (no fields, no schema), published and modified dates" "'schema' not in d and all('data' in i and 'fields' not in i and 'schema' not in i and i['published'][:2] in ('19', '20') and i['modified'] for i in d['items'])"
	status "collection ?schema=1" 200 "$(curl -sk -o "$TMP/body" -w '%{http_code}' "$URL?schema=1")"
	check "collection schema once, not per item" "isinstance(d['schema'].get('fields'), list) and all('schema' not in i for i in d['items'])"
fi
status "GET documents/" 200 "$(get /documents/)"
check "documents have id, name, title, summary, pdf, api (no body)" "all({'id', 'name', 'title', 'summary', 'pdf', 'api'} <= set(x) and 'body' not in x and (x['pdf'] is None or x['pdf']['url'].startswith('http')) for x in d['items'])"
python3 -c 'import json,sys; [print(i["api"]) for i in json.load(open(sys.argv[1]))["items"]]' "$TMP/body" > "$TMP/docs"
while read -r url; do status "document $url" 200 "$(curl -sk -o "$TMP/body" -w '%{http_code}' "$url")"; done < "$TMP/docs"

echo "== Data tables"
OUT="$(pw "
\$w = \$pages->get('parent=1, template=website, name=$SITE');
\$c = \$w->container('data-tables');
if(!\$c->id) { echo '{}'; return; }
\$names = \$w->languageNames();
\$mk = function(\$name, \$status) use (\$pages, \$c, \$names) {
	\$t = \$pages->get(\"parent=\$c, name=\$name, include=all\");
	if(!\$t->id) \$t = \$pages->newPage(['template' => 'data_table', 'parent' => \$c, 'name' => \$name, 'title' => \$name]);
	\$t->of(false); \$t->status = \$status;
	\$cell = [\$names[0] => 'def'] + (isset(\$names[1]) ? [\$names[1] => 'other'] : []);
	\$t->json_schema = json_encode(['columns' => [['name' => 'plan', 'label' => 'Plan', 'type' => 'text'], ['name' => 'price', 'label' => 'Price', 'type' => 'number'], ['name' => 'on', 'label' => 'On', 'type' => 'checkbox']]]);
	\$t->json_data = json_encode(['rows' => [['plan' => \$cell, 'price' => 9]]]);
	\$t->save(); return \$t;
};
\$mk('zz-api-test-table', 1); \$mk('zz-api-test-table-hidden', Page::statusHidden);
echo json_encode(['other' => \$names[1] ?? '']);
")"
if echo "$OUT" | grep -q '"other"'; then
	OTHER=$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["other"])' "$OUT")
	status "GET data-tables/" 200 "$(get /data-tables/)"
	check "data tables: name, title, api; hidden left out" "all({'name', 'title', 'api'} <= set(t) for t in d['items']) and any(t['name'] == 'zz-api-test-table' for t in d['items']) and not any(t['name'] == 'zz-api-test-table-hidden' for t in d['items'])"
	status "GET data-tables/{table}/" 200 "$(get /data-tables/zz-api-test-table/)"
	check "table: columns, every row has every column" "[c['name'] for c in d['columns']] == ['plan', 'price', 'on'] and d['rows'] == [{'plan': 'def', 'price': 9, 'on': False}]"
	if [[ -n "$OTHER" ]]; then
		status "table ?lang=$OTHER" 200 "$(get "/data-tables/zz-api-test-table/?lang=$OTHER")"
		check "table text in the requested language" "d['rows'][0]['plan'] == 'other'"
	fi
	status "hidden table, plain" 404 "$(get /data-tables/zz-api-test-table-hidden/)"
	status "hidden table, ?env=dev" "$DEV" "$(get "/data-tables/zz-api-test-table-hidden/?env=dev")"
	status "unknown table" 404 "$(get /data-tables/zz-nope/)"
	pw "\$c = \$pages->get('parent=1, template=website, name=$SITE')->container('data-tables'); \$c->addStatus(Page::statusUnpublished); \$c->save();" >/dev/null
	get /data-tables/ >/dev/null; check "data tables off (container unpublished): none listed" "d['items'] == []"
	status "data tables off: table 404" 404 "$(get /data-tables/zz-api-test-table/)"
	pw "\$c = \$pages->get('parent=1, template=website, name=$SITE')->container('data-tables'); \$c->removeStatus(Page::statusUnpublished); \$c->save();" >/dev/null
else
	ok "no data-tables container: skipped"
fi

echo "== Pages, common, static paths"
status "GET pages/" 200 "$(get /pages/)"
check "pages: total and items" "d['total'] == len(d['items']) > 0"
check "page rows: depth, link, api" "all({'depth', 'link', 'api'} <= set(r) for r in d['items']) and d['items'][0]['path'] == '/'"
API1="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["items"][0]["api"])' "$TMP/body")"
status "page api link" 200 "$(curl -sk -o "$TMP/body" -w '%{http_code}' "$API1")"
status "pages/?path=/ (home)" 200 "$(get "/pages/?path=/")"
check "?path=/ is the home page" "d['path'] == '/' and 'blocks' in d"
status "pages/?path=/$SITE/pages/home/ (ProcessWire path)" 200 "$(get "/pages/?path=/$SITE/pages/home/")"
check "ProcessWire path of home is the home page" "d['path'] == '/'"
status "pages/?path=unknown" 404 "$(get "/pages/?path=/zz-nope/")"
status "route/?path=/" 200 "$(get "/route/?path=/")"
status "GET common/" 200 "$(get /common/)"
check "common: website and static-paths only" "set(d) == {'website', 'static-paths'} and d['website']['name'] == '$SITE'"
status "GET static-paths/" 200 "$(get /static-paths/)"
check "static paths: params and props, home without slug" "isinstance(d, list) and d[0]['params'] == {} and all({'id', 'api', 'depth', 'parentId'} <= set(p['props']) for p in d) and any('/' in p['params'].get('slug', '') for p in d) and all(p['params'].get('slug', 'x') and not p['params'].get('slug', 'x').startswith('/') for p in d)"

echo "== Hidden and unpublished"
status "hidden page, plain" 404 "$(get /pages/$HIDDEN/)"
status "hidden page, ?env=dev" "$DEV" "$(get "/pages/$HIDDEN/?env=dev")"
status "hidden page, Env: dev header" "$DEV" "$(get /pages/$HIDDEN/ -H 'Env: dev')"
status "hidden page, ?env=prod" 404 "$(get "/pages/$HIDDEN/?env=prod")"
status "hidden page by ?path= (website path)" 404 "$(get "/pages/?path=/zz-api-test-hidden/")"
status "hidden page by ?path= (ProcessWire path)" 404 "$(get "/pages/?path=/$SITE/pages/zz-api-test-hidden/")"
status "hidden page by ?path=, ?env=dev" "$DEV" "$(get "/pages/?path=/$SITE/pages/zz-api-test-hidden/&env=dev")"
get /pages/ >/dev/null; check "routes leave the hidden page out" "not any(r['id'] == $HIDDEN for r in d['items'])"
get "/pages/?env=dev" >/dev/null
if [[ "$DEV" == 200 ]]; then check "routes with ?env=dev include it" "any(r['id'] == $HIDDEN for r in d['items'])"
else check "routes with ?env=dev still leave it out (not development)" "not any(r['id'] == $HIDDEN for r in d['items'])"; fi
status "unpublished page, plain" 404 "$(get /pages/$UNPUB/)"
status "unpublished page, ?env=dev (never)" 404 "$(get "/pages/$UNPUB/?env=dev")"
if [[ -n "$COL" ]]; then
	status "hidden item, plain" 404 "$(get /collections/$COL/zz-api-test-item/)"
	status "hidden item, ?env=dev" "$DEV" "$(get "/collections/$COL/zz-api-test-item/?env=dev")"
	get /collections/$COL/ >/dev/null; check "collection list leaves the hidden item out" "not any(i['name'] == 'zz-api-test-item' for i in d['items'])"
fi

echo "== Languages"
OUT="$(pw "
\$w = \$pages->get('parent=1, template=website, name=$SITE');
\$names = \$w->languageNames();
\$tpl = null;
foreach(\$w->pageTemplates() as \$t) if(\$templates->get(\$t) && \$templates->get(\$t)->hasField('blocks')) { \$tpl = \$t; break; }
\$type = \$w->container('blocks')->child('include=all');
if(count(\$names) < 2 || !\$tpl || !\$type->id) { echo '{}'; return; }
list(\$def, \$other) = \$names;
\$lang = \$languages->get(\$other);
\$p = \$pages->newPage(['template' => \$tpl, 'parent' => \$w->container('pages'), 'name' => 'zz-api-test-lang', 'title' => 'ZZ title']);
\$p->of(false); \$p->setLanguageValue(\$lang, 'title', ''); \$p->save();
\$p->set(\"status\$lang->id\", 1); \$p->save();
\$text = null;
foreach(BlockSchema::schemaOf(\$type)['fields'] as \$f) if(in_array(\$f['kind'], ['text', 'textarea', 'richtext'], true) && !empty(\$f['multilanguage'])) { \$text = \$f['name']; break; }
if(!\$text) { echo '{}'; return; }
\$mk = function(\$values, \$langs) use (\$p, \$type, \$languages) {
	\$i = \$p->blocks->getNew(); \$i->block = \$type; \$i->json_data = json_encode(\$values);
	foreach(\$langs as \$l) \$i->languages->add(\$languages->get(\$l));
	\$i->removeStatus(Page::statusUnpublished); \$i->save(); \$p->blocks->add(\$i);
};
\$mk([\$text => [\$def => 'all-def']], []);
\$mk([\$text => [\$def => 'only-def', \$other => 'x']], [\$def]);
\$mk([\$text => [\$def => 'y', \$other => 'only-other']], [\$other]);
\$p->save('blocks');
\$api = new WebsiteApi(\$w); \$wire->wire(\$api);
echo json_encode(['id' => \$p->id, 'other' => \$other, 'langId' => \$lang->id, 'text' => \$text,
	'titleInherits' => \$api->inherits('title', \$p), 'blockInherits' => \$api->inherits('json_data')]);
")"
if [[ "$OUT" == "{}" ]] || ! echo "$OUT" | grep -q '^{'; then
	ok "skipped: needs a website with two languages, a page template with blocks and a block type with text ($OUT)"
else
	read -r LID OTHER LANGID TEXT TINH BINH < <(python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print(d["id"], d["other"], d["langId"], d["text"], d["titleInherits"], d["blockInherits"])' "$OUT")
	status "page, default language" 200 "$(get /pages/$LID/)"
	check "blocks for all + default-only languages" "[b['data']['$TEXT'] for b in d['blocks']] == ['all-def', 'only-def']"
	status "page, ?lang=$OTHER" 200 "$(get "/pages/$LID/?lang=$OTHER")"
	check "blocks for all + $OTHER-only; blank follows json_data's Blank behavior" "[b['data']['$TEXT'] for b in d['blocks']] == [('all-def' if '$BINH' == 'True' else ''), 'only-other']"
	check "blank title follows the title field's Blank behavior" "d['title'] == ('ZZ title' if '$TINH' == 'True' else '')"
	pw "\$p = \$pages->get($LID); \$p->of(false); \$p->set('status$LANGID', 0); \$p->save(); echo 'ok';" >/dev/null
	status "page inactive in $OTHER, ?lang=$OTHER" 404 "$(get "/pages/$LID/?lang=$OTHER")"
	status "page inactive in $OTHER, default language" 200 "$(get /pages/$LID/)"
	get "/pages/?lang=$OTHER" >/dev/null; check "routes in $OTHER leave it out" "not any(r['id'] == $LID for r in d['items'])"
	get /pages/ >/dev/null; check "routes in the default language include it" "any(r['id'] == $LID for r in d['items'])"
fi

echo "== Errors"
status "unknown language" 400 "$(get "/?lang=zz-nope")"
status "unknown page" 404 "$(get /pages/999999999/)"
status "unknown menu" 404 "$(get /menus/zz-nope/)"
status "unknown collection" 404 "$(get /collections/zz-nope/)"
status "unknown global" 404 "$(get /globals/zz-nope/)"
status "unknown document" 404 "$(get /documents/zz-nope/)"
status "unknown website" 404 "$(curl -sk -o "$TMP/body" -w '%{http_code}' "$BASE/api/zz-nope-site/")"

echo
[[ $FAIL == 0 ]] && echo "All checks passed." || echo "Some checks FAILED."
exit $FAIL
