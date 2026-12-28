function HolmAdapter( editor ) {

	if ( window.__THREE_EDITOR_HOLM__ !== true ) return;

	const state = {
		me: null,
		saveTimer: null,
		saveInFlight: false,
		pendingSave: false,
		lastSavedRevision: null,
		started: false
	};

	const neutralAvatar = 'data:image/svg+xml;utf8,' + encodeURIComponent( '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#ddd"/><circle cx="12" cy="9" r="4" fill="#888"/><path d="M4 22a8 8 0 0 1 16 0" fill="#888"/></svg>' );

	const status = document.createElement( 'div' );
	status.id = 'holm-account';
	status.setAttribute( 'role', 'button' );
	status.setAttribute( 'tabindex', '0' );
	status.setAttribute( 'aria-haspopup', 'menu' );
	status.setAttribute( 'aria-label', 'Holm account' );

	const avatar = document.createElement( 'img' );
	avatar.id = 'holm-account-avatar';
	avatar.alt = '';
	avatar.decoding = 'async';
	avatar.src = neutralAvatar;
	status.appendChild( avatar );

	const menu = document.createElement( 'div' );
	menu.id = 'holm-account-menu';
	menu.setAttribute( 'role', 'menu' );
	menu.hidden = true;

	status.appendChild( menu );
	( document.querySelector( '#menubar .menu.right' ) || document.getElementById( 'menubar' ) || document.body ).appendChild( status );

	function setStatus( text ) {

		status.setAttribute( 'aria-label', text );
		status.title = text;

	}

	function setAvatar( member ) {

		avatar.src = member?.picture || neutralAvatar;

	}

	function closeMenu() {

		menu.hidden = true;

	}

	function localReturnPath() {

		return window.location.pathname + window.location.search + window.location.hash;

	}

	async function requestJSON( url, options = {} ) {

		const response = await fetch( url, {
			...options,
			headers: {
				'Accept': 'application/json',
				...options.headers
			}
		} );

		const text = await response.text();
		const data = text ? JSON.parse( text ) : null;

		if ( response.ok === false ) {

			const error = new Error( data?.error || response.statusText );
			error.status = response.status;
			throw error;

		}

		return data;

	}

	async function refreshSession() {

		try {

			state.me = await requestJSON( '/api/holm/me?returnPath=' + encodeURIComponent( localReturnPath() ), { cache: 'no-store' } );
			renderAccount();

			if ( state.me.member ) {

				const canAutosavePrivate = await loadPrivateState();

				if ( canAutosavePrivate ) {

					startAutosave();

				}

			}

		} catch ( error ) {

			console.warn( 'Holm: session unavailable.', error );
			setStatus( 'Holm ?' );

		}

	}

	function renderAccount() {

		menu.textContent = '';

		if ( state.me?.member ) {

			setAvatar( state.me.member );
			setStatus( state.me.member.name || 'Account' );

			const account = document.createElement( 'button' );
			account.type = 'button';
			account.textContent = 'Account';
			account.setAttribute( 'role', 'menuitem' );
			account.addEventListener( 'click', function () {

				window.location.href = state.me.accountURL;

			} );
			menu.appendChild( account );

			const signOut = document.createElement( 'button' );
			signOut.type = 'button';
			signOut.textContent = 'Sign out';
			signOut.setAttribute( 'role', 'menuitem' );
			signOut.addEventListener( 'click', async function () {

				try {

					await fetch( state.me.logoutURL, { method: 'POST', headers: { 'Accept': 'application/json' } } );
					window.location.reload();

				} catch ( error ) {

					console.warn( 'Holm: sign out failed.', error );

				}

			} );
			menu.appendChild( signOut );

		} else {

			setAvatar( null );
			setStatus( 'Holm account' );

			const signIn = document.createElement( 'button' );
			signIn.type = 'button';
			signIn.textContent = 'Sign in';
			signIn.setAttribute( 'role', 'menuitem' );
			signIn.addEventListener( 'click', function () {

				window.location.href = state.me.loginURL;

			} );
			menu.appendChild( signIn );

		}

	}

	async function loadPrivateState() {

		const result = await requestJSON( '/api/holm/state', { cache: 'no-store' } );

		if ( result.state === null ) return true;

		if ( editor.scene.children.length > 0 ) {

			console.warn( 'Holm: private state is available but the current scene is not empty; leaving local scene untouched.' );
			return false;

		}

		await editor.fromJSON( result.state );
		state.lastSavedRevision = result.revision;

		return true;

	}

	async function savePrivateState() {

		if ( state.me?.member === undefined || state.me.member === null ) return;

		if ( state.saveInFlight ) {

			state.pendingSave = true;
			return;

		}

		state.saveInFlight = true;
		state.pendingSave = false;

		const body = JSON.stringify( {
			revision: state.lastSavedRevision,
			state: editor.toJSON()
		} );

		try {

			const result = await requestJSON( '/api/holm/state', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body
			} );

			state.lastSavedRevision = result.revision;
			console.log( 'Holm: saved private state.' );

		} catch ( error ) {

			console.warn( 'Holm: private save failed.', error );

		} finally {

			state.saveInFlight = false;

			if ( state.pendingSave ) {

				queuePrivateSave();

			}

		}

	}

	function queuePrivateSave() {

		window.clearTimeout( state.saveTimer );
		state.saveTimer = window.setTimeout( savePrivateState, 1500 );

	}

	function startAutosave() {

		if ( state.started ) return;

		state.started = true;

		const signals = editor.signals;
		const events = [
			'cameraResetted',
			'geometryChanged',
			'objectAdded',
			'objectChanged',
			'objectRemoved',
			'materialChanged',
			'sceneBackgroundChanged',
			'sceneEnvironmentChanged',
			'sceneFogChanged',
			'sceneGraphChanged',
			'scriptChanged',
			'historyChanged'
		];

		for ( const event of events ) {

			signals[ event ].add( queuePrivateSave );

		}

	}

	status.addEventListener( 'click', function ( event ) {

		event.stopPropagation();
		menu.hidden = ! menu.hidden;

	} );

	status.addEventListener( 'keydown', function ( event ) {

		if ( event.key === 'Enter' || event.key === ' ' ) {

			event.preventDefault();
			menu.hidden = ! menu.hidden;

		} else if ( event.key === 'Escape' ) {

			closeMenu();

		}

	} );

	document.addEventListener( 'click', closeMenu );
	window.addEventListener( 'beforeunload', function () {

		if ( state.me?.member ) window.localStorage.removeItem( 'threejs-editor-holm-member' );

	} );

	refreshSession();

}

export { HolmAdapter };
