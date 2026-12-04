/**
 * UnitMap front end (vanilla ES6): hover/focus tooltip, accessible unit
 * dialog with focus trap, and the enquiry form (REST).
 *
 * Unit data is read from the data-* attributes of each <polygon> that
 * UnitMap_Frontend::render_plan() prints; user text is only ever inserted with
 * textContent / setAttribute.
 */
( function () {
	'use strict';

	const cfg = window.unitmapFrontend;
	if ( ! cfg ) {
		return;
	}
	const t = cfg.i18n || {};

	function h( tag, props, ...kids ) {
		const el = document.createElement( tag );
		Object.keys( props || {} ).forEach( ( k ) => {
			const v = props[ k ];
			if ( v === false || v === null || v === undefined ) {
				return;
			}
			if ( k === 'class' ) {
				el.className = v;
			} else if ( k === 'text' ) {
				el.textContent = v;
			} else if ( k.slice( 0, 2 ) === 'on' ) {
				el.addEventListener( k.slice( 2 ), v );
			} else if ( v === true ) {
				el.setAttribute( k, '' );
			} else {
				el.setAttribute( k, v );
			}
		} );
		kids.flat().forEach( ( c ) => {
			if ( c !== null && c !== undefined && c !== false ) {
				el.append( c );
			}
		} );
		return el;
	}

	let uid = 0;
	const unitData = ( poly ) => ( {
		code: poly.getAttribute( 'data-unit' ) || '',
		label: poly.getAttribute( 'data-label' ) || '',
		status: poly.getAttribute( 'data-status' ) || 'available',
		statusLabel: poly.getAttribute( 'data-status-label' ) || '',
		price: poly.getAttribute( 'data-price-text' ) || '',
		area: poly.getAttribute( 'data-area-text' ) || '',
		rooms: poly.getAttribute( 'data-rooms' ) || '',
		floor: poly.getAttribute( 'data-floor' ) || '',
		notes: poly.getAttribute( 'data-notes' ) || '',
	} );
	const badge = ( u ) => h( 'span', { class: 'unitmap-badge unitmap-badge-' + u.status, text: u.statusLabel } );

	/* ---------------------------------------------------------------- Dialog */
	let dialog = null; // { root, box, title, body, closeBtn }
	let opener = null;
	let currentRoot = null;

	function focusables() {
		return Array.prototype.filter.call(
			dialog.box.querySelectorAll( 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])' ),
			( el ) => el.offsetWidth > 0 || el.offsetHeight > 0
		);
	}

	function buildDialog() {
		const id = 'unitmap-dialog-' + ( ++uid );
		const title = h( 'h2', { class: 'unitmap-dialog-title', id: id + '-title', tabindex: '-1' } );
		const closeBtn = h( 'button', { type: 'button', class: 'unitmap-close', 'aria-label': t.close || 'Close', onclick: closeDialog }, h( 'span', { 'aria-hidden': 'true', text: '×' } ) );
		const body = h( 'div', { class: 'unitmap-dialog-body' } );
		const box = h( 'div', { class: 'unitmap-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id + '-title' }, closeBtn, title, body );
		const root = h( 'div', { class: 'unitmap-modal', hidden: true }, box );
		root.addEventListener( 'mousedown', ( e ) => {
			if ( e.target === root ) {
				closeDialog(); // Backdrop click.
			}
		} );
		// On document (not the dialog): while the submit button is disabled mid-request focus drops to <body>,
		// and Esc / the Tab trap must keep working then.
		document.addEventListener( 'keydown', ( e ) => {
			if ( root.hidden ) {
				return;
			}
			if ( e.key === 'Escape' ) {
				e.preventDefault();
				e.stopPropagation();
				closeDialog();
			} else if ( e.key === 'Tab' ) {
				const els = focusables();
				if ( ! els.length ) {
					e.preventDefault();
					return;
				}
				const first = els[ 0 ];
				const last = els[ els.length - 1 ];
				const active = document.activeElement;
				if ( e.shiftKey && ( active === first || active === title || ! box.contains( active ) ) ) {
					e.preventDefault();
					last.focus();
				} else if ( ! e.shiftKey && ( active === last || ! box.contains( active ) ) ) {
					e.preventDefault();
					first.focus();
				}
			}
		} );
		document.body.appendChild( root );
		return { root, box, title, body, closeBtn };
	}

	function spec( label, value ) {
		// <bdi>: keeps "95 sqft" / "$2,450,000" in reading order inside RTL (Hebrew) layouts.
		return value ? [ h( 'dt', { text: label } ), h( 'dd', {}, h( 'bdi', { text: value } ) ) ] : [];
	}

	function openDialog( root, poly ) {
		if ( ! dialog ) {
			dialog = buildDialog();
		}
		hideTip();
		opener = poly;
		currentRoot = root;
		const u = unitData( poly );
		// Same colour variables as the map (the dialog lives in <body>).
		dialog.root.style.cssText = root.getAttribute( 'style' ) || '';
		dialog.title.textContent = u.label || u.code;
		dialog.body.replaceChildren(
			h( 'p', { class: 'unitmap-dialog-status' }, badge( u ) ),
			h( 'dl', { class: 'unitmap-specs' }, spec( t.code, u.label ? u.code : '' ), spec( t.price, u.price ), spec( t.area, u.area ), spec( t.rooms, u.rooms ), spec( t.floor, u.floor ), spec( t.notes, u.notes ) ),
			buildForm( root, u )
		);
		dialog.root.hidden = false;
		document.documentElement.classList.add( 'unitmap-modal-open' );
		dialog.title.focus();
	}

	function closeDialog() {
		if ( ! dialog || dialog.root.hidden ) {
			return;
		}
		dialog.root.hidden = true;
		document.documentElement.classList.remove( 'unitmap-modal-open' );
		dialog.body.replaceChildren();
		if ( opener && document.contains( opener ) ) {
			opener.focus();
		}
		opener = null;
		currentRoot = null;
	}

	/* ------------------------------------------------------------- Enquiry form */
	function buildForm( root, u ) {
		const id = 'unitmap-f' + ( ++uid );
		const planId = root.getAttribute( 'data-plan-id' ) || '';
		const msg = h( 'div', { class: 'unitmap-form-msg', 'aria-live': 'polite' } );
		const field = ( name, label, control ) => h( 'p', { class: 'unitmap-field' }, h( 'label', { for: id + '-' + name, text: label } ), control );
		const input = ( name, type, extra ) => h( 'input', Object.assign( { type, name, id: id + '-' + name }, extra || {} ) );

		const nameIn = input( 'name', 'text', { required: true, autocomplete: 'name', maxlength: '100' } );
		const emailIn = input( 'email', 'email', { required: true, autocomplete: 'email', maxlength: '254', dir: 'ltr' } );
		const phoneIn = input( 'phone', 'tel', { autocomplete: 'tel', maxlength: '30', dir: 'ltr' } );
		const msgIn = h( 'textarea', { name: 'message', id: id + '-message', rows: '3', maxlength: '2000' } );
		const honey = input( 'website', 'text', { tabindex: '-1', autocomplete: 'off' } );
		const submit = h( 'button', { type: 'submit', class: 'unitmap-submit', text: t.send } );
		const heading = h( 'h3', { class: 'unitmap-form-title', text: t.enquire } );

		const form = h(
			'form',
			{ class: 'unitmap-form', novalidate: true },
			heading,
			field( 'name', t.name + ' *', nameIn ),
			field( 'email', t.email + ' *', emailIn ),
			field( 'phone', t.phone, phoneIn ),
			field( 'message', t.message, msgIn ),
			h( 'div', { class: 'unitmap-hp', 'aria-hidden': 'true' }, h( 'label', { for: id + '-website', text: 'Website' } ), honey ),
			h( 'input', { type: 'hidden', name: 'plan_id', value: planId } ),
			h( 'input', { type: 'hidden', name: 'unit_code', value: u.code } ),
			h( 'input', { type: 'hidden', name: 'nonce', value: '' } ),
			msg,
			h( 'p', { class: 'unitmap-actions' }, submit )
		);

		const setMsg = ( text, kind ) => {
			msg.textContent = text || '';
			msg.className = 'unitmap-form-msg' + ( kind ? ' is-' + kind : '' );
			msg.setAttribute( 'role', kind === 'error' ? 'alert' : 'status' );
		};
		const validate = () => {
			[ nameIn, emailIn ].forEach( ( el ) => el.removeAttribute( 'aria-invalid' ) );
			if ( ! nameIn.value.trim() ) {
				nameIn.setAttribute( 'aria-invalid', 'true' );
				setMsg( t.required, 'error' );
				nameIn.focus();
				return false;
			}
			if ( ! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test( emailIn.value.trim() ) ) {
				emailIn.setAttribute( 'aria-invalid', 'true' );
				setMsg( t.invalidEmail, 'error' );
				emailIn.focus();
				return false;
			}
			return true;
		};

		form.addEventListener( 'submit', async ( e ) => {
			e.preventDefault();
			if ( submit.disabled ) {
				return;
			}
			setMsg( '', '' );
			if ( ! validate() ) {
				return;
			}
			submit.disabled = true;
			form.classList.add( 'is-loading' );
			form.setAttribute( 'aria-busy', 'true' );
			submit.textContent = t.sending;
			try {
				// Fresh nonce each time: works on cached pages and for logged-out visitors.
				const nRes = await fetch( cfg.nonceUrl, { credentials: 'same-origin', cache: 'no-store' } );
				const nJson = await nRes.json();
				form.elements.nonce.value = nJson.nonce || '';
				const res = await fetch( cfg.enquiryUrl, {
					method: 'POST',
					credentials: 'same-origin',
					headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
					body: JSON.stringify( {
						plan_id: planId,
						unit_code: u.code,
						name: nameIn.value.trim(),
						email: emailIn.value.trim(),
						phone: phoneIn.value.trim(),
						message: msgIn.value,
						website: honey.value,
						nonce: nJson.nonce,
					} ),
				} );
				const json = await res.json().catch( () => ( {} ) );
				if ( res.ok && json.ok ) {
					const done = h( 'div', { class: 'unitmap-success', role: 'status', tabindex: '-1' }, h( 'p', { text: json.message || t.success } ) );
					form.replaceWith( done );
					done.focus();
					return;
				}
				setMsg( json.message || t.error, 'error' );
			} catch ( err ) {
				setMsg( t.networkError, 'error' );
			}
			submit.disabled = false;
			form.classList.remove( 'is-loading' );
			form.removeAttribute( 'aria-busy' );
			submit.textContent = t.send;
			if ( ! form.contains( document.activeElement ) ) {
				submit.focus(); // A disabled button loses focus; give it back so keyboard users are not stranded.
			}
		} );
		return form;
	}

	/* --------------------------------------------------------------- Tooltip */
	let tip = null;
	let tipStage = null;
	function ensureTip( stage ) {
		if ( ! tip ) {
			tip = h( 'div', { class: 'unitmap-tooltip', role: 'tooltip', hidden: true } );
		}
		if ( tip.parentNode !== stage ) {
			stage.appendChild( tip );
		}
		tipStage = stage;
		return tip;
	}
	function showTip( stage, poly ) {
		const u = unitData( poly );
		const el = ensureTip( stage );
		const rows = [];
		if ( u.price ) {
			rows.push( h( 'div', {}, h( 'bdi', { text: u.price } ) ) );
		}
		if ( u.area ) {
			rows.push( h( 'div', {}, h( 'bdi', { text: u.area } ) ) );
		}
		if ( u.rooms ) {
			rows.push( h( 'div', { text: t.rooms + ': ' + u.rooms } ) );
		}
		el.replaceChildren(
			h( 'div', { class: 'unitmap-tip-head' }, h( 'strong', { text: u.label || u.code } ), u.label ? h( 'span', { class: 'unitmap-tip-code', text: u.code } ) : null ),
			h( 'div', {}, badge( u ) ),
			...rows
		);
		el.hidden = false;
	}
	function hideTip() {
		if ( tip ) {
			tip.hidden = true;
		}
	}
	/** Position next to a point (stage-relative px) or above the polygon's box. */
	function placeTip( stage, poly, ev ) {
		if ( ! tip || tip.hidden ) {
			return;
		}
		const s = stage.getBoundingClientRect();
		const p = poly.getBoundingClientRect();
		let x;
		let y;
		if ( ev && typeof ev.clientX === 'number' && ev.type.indexOf( 'mouse' ) === 0 ) {
			x = ev.clientX - s.left;
			y = ev.clientY - s.top - tip.offsetHeight - 14;
		} else {
			x = p.left + p.width / 2 - s.left;
			y = p.top - s.top - tip.offsetHeight - 8;
		}
		if ( y < 4 ) {
			y = ( ev && ev.type.indexOf( 'mouse' ) === 0 ? ev.clientY - s.top + 18 : p.bottom - s.top + 8 );
		}
		const half = tip.offsetWidth / 2;
		x = Math.max( half + 4, Math.min( s.width - half - 4, x ) );
		tip.style.left = x + 'px'; // physical-ok: stage is direction:ltr, coordinates are image-relative.
		tip.style.top = Math.max( 4, y ) + 'px';
	}

	/* ------------------------------------------------------------------ Init */
	function init( root ) {
		if ( root.getAttribute( 'data-unitmap-ready' ) ) {
			return;
		}
		root.setAttribute( 'data-unitmap-ready', '1' );
		if ( ! root.querySelector( '.unitmap-stage' ) ) {
			return;
		}
		root.querySelectorAll( '.unitmap-unit' ).forEach( ( poly ) => {
			const stage = poly.closest( '.unitmap-stage' ); // One stage per level (Pro: several).
			poly.setAttribute( 'tabindex', '0' );
			poly.setAttribute( 'role', 'button' );
			poly.setAttribute( 'aria-haspopup', 'dialog' );
			poly.addEventListener( 'mouseenter', ( e ) => {
				showTip( stage, poly );
				placeTip( stage, poly, e );
			} );
			poly.addEventListener( 'mousemove', ( e ) => placeTip( stage, poly, e ) );
			poly.addEventListener( 'mouseleave', hideTip );
			poly.addEventListener( 'focus', ( e ) => {
				showTip( stage, poly );
				placeTip( stage, poly, e );
			} );
			poly.addEventListener( 'blur', hideTip );
			poly.addEventListener( 'click', () => openDialog( root, poly ) );
			poly.addEventListener( 'keydown', ( e ) => {
				if ( e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar' ) {
					e.preventDefault();
					openDialog( root, poly );
				} else if ( e.key === 'Escape' ) {
					hideTip();
				}
			} );
		} );
	}

	function boot() {
		document.querySelectorAll( '.unitmap' ).forEach( init );
	}
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', boot );
	} else {
		boot();
	}
	// For maps inserted later (AJAX, page builders): window.unitmapInit()
	window.unitmapInit = boot;
	// Small API for add-ons (the Pro level switcher / filter bar).
	window.unitmapFrontendApi = { hideTip, closeDialog };
}() );
