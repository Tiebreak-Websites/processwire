# site/hooks

Hooks only this instance needs, one per file (AutoloadHooks), ids `site/{folder}-{file}`. At
equal priority they run after the modules' hooks.

The network's hooks (access, structure rules, containers, API cache) are in the Multisite
module: `site/modules/Multisite/hooks/`.
