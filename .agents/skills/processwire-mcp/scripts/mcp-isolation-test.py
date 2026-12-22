#!/usr/bin/env python3
"""
End-to-end test: an AI app reaches only the websites of the user who connected it.

Usage: mcp-isolation-test.py <base-url> [--force]
  base-url  e.g. https://pw.ddev.site
  --force   run against a host that isn't local (*.ddev.site, localhost). It writes: never
            on production.

Makes two temporary websites (zz-mcpiso-a unpublished, as new websites are, and zz-mcpiso-b
published) and users, connects them through the real OAuth flow and tries every MCP tool on the
other website. Also: consent, PKCE, refresh, tokens on other endpoints, disconnecting, and
access that is taken away. Deletes everything it made, also when it fails.

A new MCP tool needs an entry in attacks(): the test fails for tools it doesn't know.

Run from the ProcessWire root (Python 3.8+, no packages). Set PW_PHP to override the PHP
command; "ddev exec php" is used when .ddev/ exists.
"""
import base64
import hashlib
import http.cookiejar
import json
import os
import re
import secrets
import shlex
import ssl
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

PREFIX = "zz-mcpiso-"
CLIENT = "zz-mcpiso-client"
CALLBACK = "https://client.example/cb"

args = [a for a in sys.argv[1:] if a != "--force"]
if len(args) != 1:
    sys.exit(__doc__)
BASE = args[0].rstrip("/")
HOST = urllib.parse.urlparse(BASE).hostname or ""
if not (HOST.endswith(".ddev.site") or HOST in ("localhost", "127.0.0.1")) and "--force" not in sys.argv:
    sys.exit(f"{HOST} doesn't look local. This test writes to the site; add --force if you are sure.")
if not os.path.isfile("index.php"):
    sys.exit("Run from the ProcessWire root (where index.php is).")
PHP = shlex.split(os.environ.get("PW_PHP") or ("ddev exec php" if os.path.isdir(".ddev") else "php"))

failed = []


def check(label, passed, detail=""):
    print(f"  {'ok  ' if passed else 'FAIL'}  {label}" + ("" if passed else f": {str(detail)[:500]}"))
    if not passed:
        failed.append(label)


def pw(code):
    r = subprocess.run(PHP + ["index.php", "--at-stdin"], input=code, text=True, capture_output=True, timeout=90)
    if r.returncode or "ERROR:" in r.stdout:
        raise RuntimeError((r.stdout + r.stderr)[-800:])
    return r.stdout


# ── HTTP ────────────────────────────────────────────────────────────────────────────────

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):
        return None


def browser():
    """A client with its own cookies"""
    return urllib.request.build_opener(
        urllib.request.HTTPSHandler(context=ssl._create_unverified_context()),
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()), NoRedirect)


def request(client, method, url, body=None, headers=None, form=False):
    headers = dict(headers or {})
    data = None
    if body is not None:
        data = (urllib.parse.urlencode(body) if form else json.dumps(body)).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded" if form else "application/json"
    req = urllib.request.Request(url if url.startswith("http") else BASE + url, data=data, headers=headers, method=method)
    try:
        res = client.open(req, timeout=30)
    except urllib.error.HTTPError as e:
        res = e
    text = res.read().decode(errors="replace")
    try:
        text = json.loads(text)
    except ValueError:
        pass
    return res.code, text, res.headers


def bearer(token):
    return {"Authorization": "Bearer " + token}


def rpc(token, method, params=None):
    return request(browser(), "POST", "/api/mcp/", {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}, bearer(token))


def call(token, tool, arguments):
    """(HTTP status, refused?, result or error)"""
    status, body, _ = rpc(token, "tools/call", {"name": tool, "arguments": arguments})
    if status != 200 or "result" not in body:
        return status, True, body
    return status, body["result"].get("isError", False), json.loads(body["result"]["content"][0]["text"])


# ── Setup and cleanup ───────────────────────────────────────────────────────────────────

SETUP = r"""
$ws = Websites::instance(); $out = ['cms' => (string) $config->cmsUrl];
$make = function($template, $parent, $name) use($pages) {
	$p = $pages->newPage(['template' => $template, 'parent' => $pages->get($parent)]);
	$p->name = $name; $p->title = "SECRET-$name"; $p->save(); return $p->id;
};
foreach(['a', 'b'] as $k) {
	$w = $pages->getFresh($ws->addWebsite("ZZ MCP $k", "PREFIX$k", ['default'], ['blocks-page', 'basic-page'])->id);
	if($k === 'b') { $w->of(false); $w->removeStatus(Page::statusUnpublished); $w->save(); }
	$c = fn($name) => $w->container($name)->id;
	$out[$k] = ['id' => $w->id, 'pages' => $c('pages'),
		'page' => $make('basic-page', $c('pages'), "page-$k"), 'doc' => $make('document', $c('documents'), "doc-$k"),
		'table' => $make('data_table', $c('data-tables'), "table-$k"), 'menu' => $make('menu', $c('menus'), "menu-$k"),
		'global' => $make('global', $c('globals'), "global-$k")];
}
$who = ['editor' => ['website-editor ai-agent', 'a'], 'admin' => ['website-admin ai-agent', 'a'],
	'both' => ['website-admin ai-agent', 'a b'], 'noai' => ['website-editor', 'a'], 'norole' => ['ai-agent', 'a']];
foreach($who as $name => [$roleNames, $sites]) {
	$u = $users->newUser(); $u->of(false); $u->name = "PREFIX$name"; $u->email = "PREFIX$name@example.test";
	$u->pass = $pass = 'Zz1!' . bin2hex(random_bytes(12));
	foreach(explode(' ', "guest $roleNames") as $r) $u->addRole($r);
	$list = $pages->newPageArray(); foreach(explode(' ', $sites) as $k) $list->add($pages->get($out[$k]['id']));
	$u->set('websites', $list); $users->save($u);
	$out['users'][$name] = ['id' => $u->id, 'pass' => $pass, 'key' => $modules->get('Auth')->createApiKey($u, 'zz')['key']];
}
echo 'JSON' . json_encode($out) . "\n";
""".replace("PREFIX", PREFIX)

CLEANUP = r"""
foreach($users->find('name^=PREFIX, include=all') as $u) {
	if(strpos($u->name, 'PREFIX') !== 0) continue;
	foreach(['oauth_tokens', 'oauth_grants'] as $t) $database->exec("DELETE FROM $t WHERE user_id=" . (int) $u->id);
	$users->delete($u);
}
$database->exec("DELETE g FROM oauth_grants g JOIN oauth_clients c ON c.client_id=g.client_id WHERE c.name='CLIENT'");
$database->exec("DELETE FROM oauth_clients WHERE name='CLIENT'");
foreach($pages->find('template=website, name^=PREFIX, include=all') as $w) if(strpos($w->name, 'PREFIX') === 0) $pages->delete($w, true);
echo 'LEFT=' . ($pages->count('template=website, name^=PREFIX, include=all') + $users->count('name^=PREFIX, include=all')) . "\n";
""".replace("PREFIX", PREFIX).replace("CLIENT", CLIENT)


def edit_user(name, code):
    pw(f'$u = $users->get("name={PREFIX}{name}, include=all"); $u->of(false); {code} $users->save($u);')


# ── OAuth client ────────────────────────────────────────────────────────────────────────

class App:
    """An AI app connecting through OAuth as Claude or ChatGPT does"""

    def __init__(self):
        self.http = browser()
        _, _, headers = request(self.http, "POST", "/api/mcp/", {"jsonrpc": "2.0", "id": 1, "method": "initialize"})
        found = re.search(r'resource_metadata="([^"]+)"', headers.get("WWW-Authenticate") or "")
        check("401 names the resource metadata", bool(found), headers.get("WWW-Authenticate"))
        _, resource, _ = request(self.http, "GET", found.group(1))
        self.resource = resource["resource"]
        _, self.meta, _ = request(self.http, "GET", resource["authorization_servers"][0] + "/.well-known/oauth-authorization-server")
        status, client, _ = request(self.http, "POST", self.meta["registration_endpoint"], {"client_name": CLIENT, "redirect_uris": [CALLBACK]})
        check("client registered", status == 201, client)
        self.id = client["client_id"]

    def authorize(self, verifier, redirect_uri=CALLBACK):
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
        return request(self.http, "GET", self.meta["authorization_endpoint"] + "?" + urllib.parse.urlencode({
            "response_type": "code", "client_id": self.id, "redirect_uri": redirect_uri, "state": "st",
            "code_challenge": challenge, "code_challenge_method": "S256", "resource": self.resource}))

    def token(self, **body):
        status, data, _ = request(self.http, "POST", self.meta["token_endpoint"], {"client_id": self.id, **body}, form=True)
        return status, data

    def exchange(self, code, verifier):
        return self.token(grant_type="authorization_code", code=code, code_verifier=verifier, redirect_uri=CALLBACK, resource=self.resource)

    def refresh(self, token):
        return self.token(grant_type="refresh_token", refresh_token=token)


class Person:
    """A user logged in to the CMS app"""

    def __init__(self, name, password):
        self.http = browser()
        status, data, _ = request(self.http, "POST", "/api/auth/login/", {"login": PREFIX + name, "password": password})
        if status != 200:
            raise RuntimeError(f"{name} can't log in: {data}")
        self.csrf = {"X-CSRF-Token": data["csrf"]["tokenValue"]}

    def consent(self, app):
        """(consent screen data, status, code, verifier)"""
        verifier = secrets.token_urlsafe(48)
        _, _, headers = app.authorize(verifier)
        url = f"/api/oauth/requests/{headers['Location'].split('request=')[1]}/"
        _, info, _ = request(self.http, "GET", url)
        status, answer, _ = request(self.http, "POST", url, {"approve": True}, self.csrf)
        code = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(answer["redirect"]).query))["code"] if status == 200 else None
        return info, status, code, verifier

    def connect(self, app):
        info, _, code, verifier = self.consent(app)
        status, tokens = app.exchange(code, verifier)
        if status != 200:
            raise RuntimeError(tokens)
        return info, tokens, code, verifier

    def connections(self):
        return request(self.http, "GET", "/api/oauth/connections/")[1]["items"]

    def disconnect(self, id):
        return request(self.http, "DELETE", f"/api/oauth/connections/{id}/", None, self.csrf)[0]


# ── Every tool, aimed at website B ──────────────────────────────────────────────────────

def attacks(site, b):
    """Calls that must be refused: `site` is B, or the user's own A with things of B"""
    own = site.endswith("a")
    w = {"website": site}
    calls = [
        ("find_pages", {**w, "parent": b["pages"]}), ("find_pages", {**w, "parent": b["page"]}),
        ("get_page", {**w, "page": b["page"]}), ("get_page", {**w, "page": b["id"]}), ("get_page", {**w, "page": b["doc"]}),
        ("update_page", {**w, "page": b["page"], "title": "HACK"}), ("trash_page", {**w, "page": b["page"]}),
        ("create_page", {**w, "template": "basic-page", "title": "HACK", "parent": b["pages"]}),
        ("create_page", {**w, "template": "basic-page", "title": "HACK", "parent": b["page"]}),
        ("get_document", {**w, "document": "doc-b"}), ("update_document", {**w, "document": "doc-b", "title": "HACK"}),
        ("get_data_table", {**w, "table": "table-b"}), ("update_data_table", {**w, "table": "table-b", "title": "HACK"}),
        ("get_global", {**w, "global": "global-b"}), ("update_global", {**w, "global": "global-b", "title": "HACK"}),
        ("get_sheet_and_costs_table", {**w, "table": "x"}), ("update_sheet_and_costs_table", {**w, "table": "x", "title": "HACK"}),
        ("get_blueprint_item", {**w, "item": "x"}),
        ("list_page_revisions", {"page": b["page"]}), ("compare_page_revision", {"page": b["page"], "revision": 1}),
        ("restore_page_revision", {"page": b["page"], "revision": 1}),
    ]
    if not own:
        calls += [(tool, w) for tool in (
            "get_website", "list_block_types", "find_pages", "list_documents", "list_data_tables", "list_globals",
            "list_sheet_and_costs_tables", "list_blueprint_items")]
        calls += [(tool, {**w, "title": "HACK"}) for tool in ("create_document", "create_data_table", "create_sheet_and_costs_table")]
    return calls


# Tools without a website or page to aim at: checked on their own
UNSCOPED = {"list_websites"}
# Superusers and network administrators only: must not be offered to website users
SUPERUSER = {"list_website_snapshots", "take_website_snapshot", "restore_website_snapshot"}


def run(data):
    a, b, users = data["a"], data["b"], data["users"]
    A, B = PREFIX + "a", PREFIX + "b"

    print("== Connecting")
    app = App()
    check("unregistered redirect_uri refused", app.authorize("x" * 50, "https://evil.example/cb")[0] == 400)
    people, tokens = {}, {}
    for name, sites in (("editor", [A]), ("admin", [A]), ("both", [A, B])):
        people[name] = Person(name, users[name]["pass"])
        info, tokens[name], code, verifier = people[name].connect(app)
        check(f"{name}: consent lists {', '.join(sites)}", sorted(w["name"] for w in info["websites"]) == sites, info)
        check(f"{name}: a code works once", app.exchange(code, verifier)[0] == 400)
        _, _, result = call(tokens[name]["access_token"], "list_websites", {})
        check(f"{name}: list_websites is the same", sorted(w["name"] for w in result.get("items", [])) == sites, result)
    _, _, code, _ = people["editor"].consent(app)
    check("wrong PKCE verifier refused", app.exchange(code, "w" * 50)[0] == 400)
    info, status, _, _ = Person("noai", users["noai"]["pass"]).consent(app)
    check("without ai-agent: consent refused", status == 403 and info["allowed"] is False, info)
    check("without ai-agent: MCP 403", call(users["noai"]["key"], "list_websites", {})[0] == 403)
    check("ai-agent without a website role: nothing", call(users["norole"]["key"], "find_pages", {"website": A})[1]
          and call(users["norole"]["key"], "list_page_revisions", {"page": a["page"]})[1])

    print("== Other websites")
    state = ("foreach([" + ",".join(str(i) for i in b.values()) + r"""] as $i) { $p = $pages->getFresh($i);
        echo "$p->id|$p->parent_id|$p->name|$p->status|" . $p->getUnformatted('title') . "|$p->modified|" . $p->numChildren(false) . "\n"; }""")
    before = pw(state)
    for name in ("editor", "admin"):
        token = tokens[name]["access_token"]
        offered = {t["name"] for t in rpc(token, "tools/list")[1]["result"]["tools"]}
        calls = attacks(B, b) + attacks(A, b)
        unknown = offered - {tool for tool, _ in calls} - UNSCOPED
        check(f"{name}: every tool is tested", not unknown, f"add to attacks(): {sorted(unknown)}")
        check(f"{name}: no superuser tools", not offered & SUPERUSER, offered & SUPERUSER)
        calls = [c for c in calls if c[0] in offered]
        with ThreadPoolExecutor(4) as pool:
            results = list(pool.map(lambda c: call(token, *c), calls))
        bad = [(c, r) for c, r in zip(calls, results) if not r[1] or "SECRET" in json.dumps(r[2])]
        check(f"{name}: {len(calls)} calls on website B refused", not bad, bad)
        check(f"{name}: can't move a page into B", call(token, "update_page", {"website": A, "page": a["page"], "parent": b["pages"]})[1])
        _, _, found = call(token, "find_pages", {"website": A, "q": f"SECRET, has_parent={b['pages']}"})
        check(f"{name}: search can't leave the website", "page-b" not in json.dumps(found), found)
        check(f"{name}: works on its own (unpublished) website", not call(token, "update_page", {"website": A, "page": a["page"], "title": f"by {name}"})[1])
    check("instructions don't name website B", B not in json.dumps(rpc(tokens["editor"]["access_token"], "initialize")[1]))
    check("website B is unchanged", pw(state) == before)
    both = tokens["both"]["access_token"]
    check("both: works on A and B", not any(call(both, "update_page", {"website": s, "page": p["page"], "title": "by both"})[1] for s, p in ((A, a), (B, b))))
    check("both: can't move pages between them", call(both, "update_page", {"website": A, "page": a["page"], "parent": b["pages"]})[1])
    key = bearer(users["editor"]["key"])
    check("API key: can't write to B", request(browser(), "PATCH", f"/api/pw/pages/{b['page']}/", {"title": "HACK"}, key)[0] in (403, 404))
    check("API key: can't give itself B", request(browser(), "PATCH", f"/api/pw/pages/{users['editor']['id']}/", {"fields": {"websites": [b["id"]]}}, key)[0] in (400, 403, 404))

    print("== App tokens stay on the MCP server, out of the account")
    app_token = bearer(tokens["editor"]["access_token"])
    paths = ["/api/pw/pages/", "/api/me/websites/", "/api/auth/me/", "/api/abilities/", "/api/oauth/connections/", "/api/login/passkeys/"]
    paths += ["/api/mcp/?" + q for q in ("%69t=/api/auth/me/", "i%74=api/me/websites/", "x=1&%69t=/api/abilities/", "%69t=/api/login/passkeys/", "it=/api/auth/me/")]
    for path in paths:
        status, body, _ = request(browser(), "GET", path, None, app_token)
        check(f"401 on {path}", status == 401, (status, body))
    session = people["editor"]
    for method, path in (("GET", "passkeys/"), ("POST", "passkeys/options/"), ("POST", "passkeys/"), ("PATCH", "passkeys/1/"), ("DELETE", "passkeys/1/"),
                         ("GET", "two-factor/settings/"), ("POST", "two-factor/authenticator/"), ("POST", "two-factor/authenticator/enable/"),
                         ("POST", "two-factor/email/"), ("POST", "two-factor/email/enable/"), ("POST", "two-factor/code/"),
                         ("POST", "two-factor/disable/"), ("POST", "two-factor/recovery-codes/"), ("POST", "password/"), ("POST", "email/")):
        status, body, _ = request(browser(), method, "/api/login/" + path, None if method == "GET" else {"credential": {}, "code": "1"}, key)
        check(f"API key: 403 on {method} /api/login/{path}", status == 403, (status, body))
    check("logged in: passkeys and 2FA still work",
          request(session.http, "GET", "/api/login/passkeys/")[0] == 200
          and request(session.http, "POST", "/api/login/passkeys/options/", {}, session.csrf)[0] == 200
          and request(session.http, "GET", "/api/login/two-factor/settings/")[0] == 200)

    print("== Refreshing and disconnecting")
    listed = session.connections()
    old = tokens["editor"]
    status, new = app.refresh(old["refresh_token"])
    check("refresh gives a new pair", status == 200, new)
    check("the old access token stops", call(old["access_token"], "list_websites", {})[0] == 401)
    check("a retry within a minute is refused, the app stays connected",
          app.refresh(old["refresh_token"])[0] == 400 and call(new["access_token"], "list_websites", {})[0] == 200)
    now = session.connections()
    check("the connection keeps its id and date", [(c["id"], c["connected"]) for c in now] == [(c["id"], c["connected"]) for c in listed], (listed, now))
    pw(f'$database->exec("UPDATE oauth_tokens SET created=DATE_SUB(created, INTERVAL 5 MINUTE) WHERE user_id={int(users["editor"]["id"])}");')
    check("an old refresh token used later ends the connection",
          app.refresh(old["refresh_token"])[0] == 400 and call(new["access_token"], "list_websites", {})[0] == 401)
    _, fresh, _, _ = session.connect(app)
    listed = session.connections()
    _, fresh = app.refresh(fresh["refresh_token"])
    check("nobody else can disconnect it", people["both"].disconnect(listed[0]["id"]) == 404)
    check("disconnect works from a list loaded before a refresh", session.disconnect(listed[0]["id"]) == 200
          and call(fresh["access_token"], "list_websites", {})[0] == 401 and app.refresh(fresh["refresh_token"])[0] == 400)

    print("== Taking access away")
    edit_user("admin", '$u->title = "x"; $u->email = "' + PREFIX + 'admin2@example.test";')
    check("other changes to a user keep their apps", call(tokens["admin"]["access_token"], "list_websites", {})[0] == 200)
    edit_user("both", f'$u->websites->remove($pages->get({b["id"]}));')
    check("website removed: gone at once, the other stays", call(both, "get_page", {"website": B, "page": b["page"]})[1]
          and not call(both, "get_page", {"website": A, "page": a["page"]})[1])
    edit_user("both", '$u->removeRole("ai-agent");')
    check("ai-agent removed: 403", call(both, "list_websites", {})[0] == 403)
    edit_user("admin", '$u->pass = "Zz1!" . bin2hex(random_bytes(12));')
    check("new password: apps disconnected", call(tokens["admin"]["access_token"], "list_websites", {})[0] == 401
          and app.refresh(tokens["admin"]["refresh_token"])[0] == 400)
    _, last, _, _ = session.connect(app)
    status, body, _ = request(session.http, "POST", "/api/login/password/", {"current": users["editor"]["pass"], "password": "Zz1!" + secrets.token_hex(12)}, session.csrf)
    check("new password in Account: apps disconnected", status == 200 and call(last["access_token"], "list_websites", {})[0] == 401, body)
    edit_user("editor", "$u->addStatus(Page::statusUnpublished);")
    check("user deactivated: API key 401", call(users["editor"]["key"], "list_websites", {})[0] == 401)


try:
    print(f"== Creating websites {PREFIX}a, {PREFIX}b and users")
    if "LEFT=0" not in pw(CLEANUP):
        sys.exit("Couldn't remove what an earlier run left")
    run(json.loads(re.search(r"^JSON(.*)$", pw(SETUP), re.M).group(1)))
finally:
    print("== Deleting them")
    out = pw(CLEANUP)
    check("everything deleted", "LEFT=0" in out, out)

print(f"\n{len(failed)} checks FAILED." if failed else "\nAll checks passed.")
sys.exit(1 if failed else 0)
