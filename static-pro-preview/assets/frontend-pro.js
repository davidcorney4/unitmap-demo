/**
 * UnitMap Pro front end (vanilla ES6): in-map level tabs + filter bar.
 * Runs after frontend-map.js (script dependency), on the markup printed by
 * UnitMap_Pro_Frontend. Physically absent from the Free build.
 */
( function () {
	'use strict';

	const cfg = window.unitmapPro || {};
	const t = cfg.i18n || {};
	const api = window.unitmapFrontendApi || { hideTip() {}, closeDialog() {} };
	const fmt = ( str, a, b ) => String( str || '' ).replace( '%1$s', a ).replace( '%2$s', b );
	const num = ( v ) => ( v === '' || v === null || v === undefined || isNaN( parseFloat( v ) ) ? null : parseFloat( v ) );

	function setup( root ) {
		if ( root.getAttribute( 'data-unitmap-pro-ready' ) ) {
			return;
		}
		root.setAttribute( 'data-unitmap-pro-ready', '1' );
		const tabs = Array.prototype.slice.call( root.querySelectorAll( '.unitmap-levels [role="tab"]' ) );
		const stages = Array.prototype.slice.call( root.querySelectorAll( '.unitmap-stage' ) );
		const form = root.querySelector( '.unitmap-filters' );
		const count = root.querySelector( '.unitmap-count' );
		const current = () => stages.find( ( s ) => ! s.hidden ) || stages[ 0 ];

		/* ------------------------------------------------------------ Filters */
		function matches( poly, f ) {
			if ( f.status && poly.getAttribute( 'data-status' ) !== f.status ) {
				return false;
			}
			const price = num( poly.getAttribute( 'data-price' ) );
			if ( f.min !== null && ( price === null || price < f.min ) ) {
				return false;
			}
			if ( f.max !== null && ( price === null || price > f.max ) ) {
				return false;
			}
			if ( f.rooms && poly.getAttribute( 'data-rooms' ) !== f.rooms ) {
				return false;
			}
			if ( f.floor && poly.getAttribute( 'data-floor' ) !== f.floor ) {
				return false;
			}
			return true;
		}
		function values() {
			const el = ( n ) => ( form && form.elements[ n ] ? form.elements[ n ].value.trim() : '' );
			return { status: el( 'status' ), min: num( el( 'price_min' ) ), max: num( el( 'price_max' ) ), rooms: el( 'rooms' ), floor: el( 'floor' ) };
		}
		function apply() {
			const f = values();
			stages.forEach( ( stage ) => {
				let shown = 0;
				const polys = stage.querySelectorAll( '.unitmap-unit' );
				polys.forEach( ( poly ) => {
					const ok = matches( poly, f );
					poly.classList.toggle( 'is-dimmed', ! ok );
					if ( ok ) {
						poly.setAttribute( 'tabindex', '0' );
						poly.removeAttribute( 'aria-hidden' );
						shown++;
					} else {
						if ( document.activeElement === poly ) {
							poly.blur();
						}
						poly.setAttribute( 'tabindex', '-1' );
						poly.setAttribute( 'aria-hidden', 'true' );
					}
				} );
				stage.setAttribute( 'data-shown', String( shown ) );
				stage.setAttribute( 'data-total', String( polys.length ) );
				const tab = stage.id ? root.querySelector( '[aria-controls="' + stage.id + '"] .unitmap-level-count' ) : null;
				if ( tab ) {
					tab.textContent = String( shown );
				}
			} );
			api.hideTip();
			const cur = current();
			if ( count && cur ) {
				const shown = cur.getAttribute( 'data-shown' );
				const total = cur.getAttribute( 'data-total' );
				count.textContent = fmt( t.showing, shown, total ) + ( shown === '0' && total !== '0' ? ' ' + ( t.none || '' ) : '' );
			}
		}
		if ( form ) {
			form.addEventListener( 'input', apply );
			form.addEventListener( 'change', apply );
			form.addEventListener( 'submit', ( e ) => e.preventDefault() );
			form.addEventListener( 'reset', () => setTimeout( apply, 0 ) );
		}

		/* --------------------------------------------------------- Level tabs */
		function select( tab, focus ) {
			tabs.forEach( ( x ) => {
				const on = x === tab;
				x.setAttribute( 'aria-selected', on ? 'true' : 'false' );
				x.setAttribute( 'tabindex', on ? '0' : '-1' );
				x.classList.toggle( 'is-active', on );
			} );
			const panel = tab.getAttribute( 'aria-controls' );
			stages.forEach( ( s ) => {
				s.hidden = s.id !== panel;
			} );
			root.setAttribute( 'data-level', tab.getAttribute( 'data-level' ) || '' );
			api.hideTip();
			if ( focus ) {
				tab.focus();
			}
			apply();
		}
		tabs.forEach( ( tab, i ) => {
			tab.addEventListener( 'click', () => select( tab, false ) );
			tab.addEventListener( 'keydown', ( e ) => {
				const rtl = getComputedStyle( root ).direction === 'rtl';
				let k = -1;
				if ( e.key === 'ArrowRight' ) {
					k = rtl ? i - 1 : i + 1;
				} else if ( e.key === 'ArrowLeft' ) {
					k = rtl ? i + 1 : i - 1;
				} else if ( e.key === 'Home' ) {
					k = 0;
				} else if ( e.key === 'End' ) {
					k = tabs.length - 1;
				} else {
					return;
				}
				e.preventDefault();
				k = ( k + tabs.length ) % tabs.length;
				select( tabs[ k ], true );
			} );
		} );
		// Load the other levels' images in the background so switching is instant.
		const preload = () => stages.forEach( ( s ) => {
			const img = s.querySelector( 'img' );
			if ( img && img.getAttribute( 'loading' ) === 'lazy' ) {
				img.setAttribute( 'loading', 'eager' );
			}
		} );
		if ( tabs.length ) {
			if ( document.readyState === 'complete' ) {
				preload();
			} else {
				window.addEventListener( 'load', preload );
			}
		}
		apply();
	}

	function boot() {
		document.querySelectorAll( '.unitmap' ).forEach( setup );
	}
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', boot );
	} else {
		boot();
	}
	window.unitmapProInit = boot;
}() );
