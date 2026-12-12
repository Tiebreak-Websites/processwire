/**
 * Login module: passkeys in the ProcessWire admin
 *
 * - Login form (#LoginPasskey): "Log in with a passkey", and passkeys in the user name field's
 *   autofill (conditional mediation) where the browser supports it.
 * - Profile (#LoginPasskeys): add, rename and remove passkeys, and tell the passkey provider
 *   which passkeys still exist (Signal API).
 *
 * Talks to /api/login/… with the admin's session (same origin). The browser's WebAuthn JSON
 * helpers are used when present, with a small fallback for older browsers.
 */
(function () {
	'use strict';

	if (!window.PublicKeyCredential) return;

	/* base64url <-> ArrayBuffer, for browsers without the JSON helpers */
	function toBuffer(value) {
		var s = value.replace(/-/g, '+').replace(/_/g, '/');
		s += '===='.slice(0, (4 - (s.length % 4)) % 4);
		var bin = atob(s), bytes = new Uint8Array(bin.length);
		for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return bytes.buffer;
	}
	function fromBuffer(buffer) {
		var bytes = new Uint8Array(buffer), bin = '';
		for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
		return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	}
	function mapIds(list) {
		return (list || []).map(function (c) { return Object.assign({}, c, { id: toBuffer(c.id) }); });
	}
	function requestOptions(json) {
		if (PublicKeyCredential.parseRequestOptionsFromJSON) return PublicKeyCredential.parseRequestOptionsFromJSON(json);
		return Object.assign({}, json, { challenge: toBuffer(json.challenge), allowCredentials: mapIds(json.allowCredentials) });
	}
	function creationOptions(json) {
		if (PublicKeyCredential.parseCreationOptionsFromJSON) return PublicKeyCredential.parseCreationOptionsFromJSON(json);
		return Object.assign({}, json, {
			challenge: toBuffer(json.challenge),
			user: Object.assign({}, json.user, { id: toBuffer(json.user.id) }),
			excludeCredentials: mapIds(json.excludeCredentials)
		});
	}
	function credentialJSON(credential) {
		if (typeof credential.toJSON === 'function') {
			try { return credential.toJSON(); } catch (e) { /* fall back below */ }
		}
		var r = credential.response, response = { clientDataJSON: fromBuffer(r.clientDataJSON) };
		if (r.attestationObject) {
			response.attestationObject = fromBuffer(r.attestationObject);
			response.transports = typeof r.getTransports === 'function' ? r.getTransports() : [];
		} else {
			response.authenticatorData = fromBuffer(r.authenticatorData);
			response.signature = fromBuffer(r.signature);
			if (r.userHandle) response.userHandle = fromBuffer(r.userHandle);
		}
		return { id: credential.id, rawId: fromBuffer(credential.rawId), type: credential.type, response: response, clientExtensionResults: {} };
	}

	function api(url, method, body, csrf) {
		var headers = { Accept: 'application/json' };
		if (body !== undefined) headers['Content-Type'] = 'application/json';
		if (csrf) headers['X-CSRF-Token'] = csrf;
		return fetch(url, {
			method: method, headers: headers, credentials: 'same-origin', cache: 'no-store',
			body: body === undefined ? undefined : JSON.stringify(body)
		}).then(function (res) {
			return res.json().catch(function () { return {}; }).then(function (data) {
				if (!res.ok) {
					var error = new Error(data.message || res.statusText);
					error.status = res.status;
					throw error;
				}
				return data;
			});
		});
	}

	function showError(box, message) {
		var el = box.querySelector('.LoginPasskeyError');
		if (el) el.textContent = message || '';
	}

	/* ---------------------------------------------------------------------------------- */
	/* Login form                                                                          */
	/* ---------------------------------------------------------------------------------- */

	function initLogin(box) {
		var api_ = box.getAttribute('data-api');
		var button = document.getElementById('LoginPasskeyButton');
		var nameInput = document.getElementById('login_name');
		var autofill = new AbortController();
		box.hidden = false;

		function signIn(mediation) {
			return api(api_ + 'passkey/options/', 'POST', {}).then(function (json) {
				var publicKey = requestOptions(json);
				var options = { publicKey: publicKey, signal: autofill.signal };
				if (mediation) options.mediation = mediation;
				return navigator.credentials.get(options).then(function (credential) {
					var encoded = credentialJSON(credential);
					return api(api_ + 'passkey/', 'POST', { credential: encoded, app: 'admin' }).then(function () {
						window.location.replace(window.location.href.split('#')[0]);
					}, function (error) {
						if (error.status === 404 && PublicKeyCredential.signalUnknownCredential) {
							PublicKeyCredential.signalUnknownCredential({ rpId: json.rpId, credentialId: encoded.id }).catch(function (e) { console.warn(e); });
						}
						throw error;
					});
				});
			});
		}

		function startAutofill() {
			if (!nameInput || !PublicKeyCredential.getClientCapabilities) return;
			PublicKeyCredential.getClientCapabilities().then(function (caps) {
				if (!caps.conditionalGet) return;
				nameInput.setAttribute('autocomplete', 'username webauthn');
				signIn('conditional').catch(function (error) {
					if (error.name === 'NotAllowedError' || error.name === 'AbortError') return;
					showError(box, error.message || box.getAttribute('data-failed'));
				});
			}).catch(function () {});
		}

		button.addEventListener('click', function () {
			autofill.abort();
			autofill = new AbortController();
			showError(box, '');
			button.disabled = true;
			signIn().catch(function (error) {
				if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
					showError(box, error.status ? error.message : box.getAttribute('data-failed'));
				}
				button.disabled = false;
				startAutofill();
			});
		});

		startAutofill();
	}

	/* ---------------------------------------------------------------------------------- */
	/* Profile                                                                             */
	/* ---------------------------------------------------------------------------------- */

	function initProfile(box) {
		var base = box.getAttribute('data-api') + 'passkeys/';
		var csrf = box.getAttribute('data-csrf');
		var rpId = box.getAttribute('data-rp-id');
		var userId = box.getAttribute('data-user-id');
		var addButton = document.getElementById('LoginPasskeyAdd');
		var addRow = box.querySelector('.LoginPasskeyAddRow');
		if (addRow) addRow.hidden = false;

		function reload() { window.location.replace(window.location.href.split('#')[0]); }
		function fail(error) {
			if (error && (error.name === 'NotAllowedError' || error.name === 'AbortError')) return;
			if (error && error.name === 'InvalidStateError') return showError(box, 'This device already has a passkey for your account.');
			showError(box, (error && error.message) || 'Something went wrong');
		}

		// Tell the passkey provider which passkeys this account still has
		if (PublicKeyCredential.signalAllAcceptedCredentials) {
			try {
				PublicKeyCredential.signalAllAcceptedCredentials({
					rpId: rpId, userId: userId, allAcceptedCredentialIds: JSON.parse(box.getAttribute('data-credential-ids') || '[]')
				}).catch(function (e) { console.warn('Passkey sync:', e); });
			} catch (e) { console.warn('Passkey sync:', e); }
		}

		addButton.addEventListener('click', function () {
			showError(box, '');
			addButton.disabled = true;
			api(base + 'options/', 'POST', {}, csrf).then(function (json) {
				var publicKey = creationOptions(json);
				return navigator.credentials.create({ publicKey: publicKey }).then(function (credential) {
					var encoded = credentialJSON(credential);
					return api(base, 'POST', { credential: encoded }, csrf).then(reload, function (error) {
						if (PublicKeyCredential.signalUnknownCredential) {
							PublicKeyCredential.signalUnknownCredential({ rpId: json.rp.id, credentialId: encoded.id }).catch(function (e) { console.warn(e); });
						}
						throw error;
					});
				});
			}).catch(function (error) {
				addButton.disabled = false;
				fail(error);
			});
		});

		box.addEventListener('click', function (event) {
			var rename = event.target.closest('.LoginPasskeyRename');
			var remove = event.target.closest('.LoginPasskeyRemove');
			if (rename) {
				var name = window.prompt(box.getAttribute('data-rename'), rename.getAttribute('data-name'));
				if (name === null || !name.trim()) return;
				api(base + rename.getAttribute('data-id') + '/', 'PATCH', { name: name.trim() }, csrf).then(reload, fail);
			} else if (remove) {
				var message = box.getAttribute('data-confirm-remove').replace('%s', remove.getAttribute('data-name'));
				if (!window.confirm(message)) return;
				api(base + remove.getAttribute('data-id') + '/', 'DELETE', undefined, csrf).then(reload, fail);
			}
		});
	}

	function init() {
		var login = document.getElementById('LoginPasskey');
		var profile = document.getElementById('LoginPasskeys');
		if (login) initLogin(login);
		if (profile) initProfile(profile);
	}

	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
