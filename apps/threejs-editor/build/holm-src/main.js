const MAX_STATE_BYTES = 8 * 1024 * 1024;
const STATE_KEY = 'editor-state';
const REVISION_KEY = 'editor-revision';

function json( data, init = {} ) {

	const headers = new Headers( init.headers );
	headers.set( 'Content-Type', 'application/json; charset=utf-8' );
	headers.set( 'Cache-Control', 'no-store' );
	return new Response( JSON.stringify( data ), { ...init, headers } );

}

function error( status, message ) {

	return json( { error: message }, { status } );

}

function absoluteURL( requestURL, target ) {

	return new URL( target, requestURL ).toString();

}

function safeReturnPath( value ) {

	if ( typeof value !== 'string' || value === '' ) return '/';
	if ( value.startsWith( '/' ) === false ) return '/';
	if ( value.startsWith( '//' ) ) return '/';
	return value;

}

function byteLength( value ) {

	return new TextEncoder().encode( value ).byteLength;

}

export default {

	async fetch( request, env ) {

		const url = new URL( request.url );

		if ( url.pathname === '/api/holm/me' && request.method === 'GET' ) {

			const returnPath = safeReturnPath( url.searchParams.get( 'returnPath' ) );
			const member = env.holm.auth.getMember();

			return json( {
				member: member ? {
					id: member.id,
					name: member.name || '',
					picture: member.picture || ''
				} : null,
				loginURL: absoluteURL( request.url, env.holm.auth.getLoginURL( returnPath ) ),
				logoutURL: absoluteURL( request.url, env.holm.auth.getLogoutURL() ),
				accountURL: absoluteURL( request.url, env.holm.auth.getAccountURL( returnPath ) )
			} );

		}

		if ( url.pathname === '/api/holm/state' && request.method === 'GET' ) {

			if ( env.holm.auth.isLoggedIn() === false ) return error( 401, 'Sign in required.' );

			const state = env.holm.app.member.kv.get( STATE_KEY ) ?? null;
			const revision = env.holm.app.member.kv.get( REVISION_KEY ) ?? null;

			return json( { state, revision } );

		}

		if ( url.pathname === '/api/holm/state' && request.method === 'POST' ) {

			if ( env.holm.auth.isLoggedIn() === false ) return error( 401, 'Sign in required.' );

			let payload;

			try {

				payload = await request.json();

			} catch ( e ) {

				return error( 400, 'Invalid JSON.' );

			}

			if ( payload === null || typeof payload !== 'object' || payload.state === undefined ) {

				return error( 400, 'Missing editor state.' );

			}

			const serialized = JSON.stringify( payload.state );
			const size = byteLength( serialized );

			if ( size > MAX_STATE_BYTES ) {

				return error( 413, 'Project is too large for this Holm adapter build.' );

			}

			const currentRevision = env.holm.app.member.kv.get( REVISION_KEY ) ?? null;

			if ( payload.revision !== null && payload.revision !== undefined && currentRevision !== null && payload.revision !== currentRevision ) {

				return error( 409, 'A newer private save exists. Reload before saving again.' );

			}

			const nextRevision = crypto.randomUUID();

			env.holm.app.member.kv.set( STATE_KEY, payload.state );
			env.holm.app.member.kv.set( REVISION_KEY, nextRevision );

			return json( { ok: true, revision: nextRevision, size } );

		}

		return env.holm.web.fetch( request );

	}

};
