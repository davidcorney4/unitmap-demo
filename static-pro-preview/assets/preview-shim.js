/* Static preview only: answers the two UnitMap REST calls locally so the real front-end script runs
   unchanged without WordPress. Nothing is sent anywhere. */
( function () {
	'use strict';
	const realFetch = window.fetch ? window.fetch.bind( window ) : null;
	const reply = ( body, delay ) => new Promise( ( resolve ) => setTimeout( () => resolve( new Response( JSON.stringify( body ), { status: 200, headers: { 'Content-Type': 'application/json' } } ) ), delay ) );
	window.fetch = function ( url, opts ) {
		const u = String( url && url.url ? url.url : url );
		if ( u.indexOf( '__unitmap-preview/nonce' ) !== -1 ) {
			return reply( { nonce: 'preview' }, 50 );
		}
		if ( u.indexOf( '__unitmap-preview/enquiry' ) !== -1 ) {
			return reply( { ok: true, message: ( window.unitmapPreview || {} ).message || 'Preview only — nothing was sent.' }, 500 );
		}
		return realFetch ? realFetch( url, opts ) : Promise.reject( new Error( 'fetch unavailable' ) );
	};
}() );
