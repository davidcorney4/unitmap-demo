<?php
/**
 * UnitMap sample-project importer for the Playground demos and the wp.org screenshots.
 * Not part of the plugin. All data is fictional sample data ("Harbor Court — sample project").
 *
 * Usage (after WordPress + UnitMap are loaded):
 *   require 'import-sample.php';
 *   unitmap_demo_import( '/path/sample-projects.json', 'en'|'he', 'free'|'pro', '/path/to/assets' );
 *
 * @package UnitMap
 */

function unitmap_demo_import( $json_file, $lang, $variant, $assets_dir ) {
	require_once ABSPATH . 'wp-admin/includes/image.php';
	$all = json_decode( file_get_contents( $json_file ), true );
	if ( empty( $all[ $lang ][ $variant ] ) ) {
		return new WP_Error( 'unitmap_demo', 'Unknown sample ' . $lang . '/' . $variant );
	}
	$p    = $all[ $lang ];
	$user = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) );
	wp_set_current_user( $user ? (int) $user[0] : 1 );

	$images = array();
	$levels = array();
	foreach ( $p[ $variant ]['levels'] as $level ) {
		$file = $level['image'];
		if ( ! isset( $images[ $file ] ) ) {
			$bits = wp_upload_bits( $file, null, file_get_contents( trailingslashit( $assets_dir ) . $file ) );
			$id   = wp_insert_attachment( array( 'post_mime_type' => 'image/png', 'post_title' => preg_replace( '/\.png$/', '', $file ), 'post_status' => 'inherit' ), $bits['file'] );
			wp_update_attachment_metadata( $id, wp_generate_attachment_metadata( $id, $bits['file'] ) );
			$images[ $file ] = $id;
		}
		$level['image_id'] = $images[ $file ];
		unset( $level['image'] );
		$levels[] = $level;
	}
	$data = array(
		'version'  => 1,
		'settings' => array_merge( array( 'notify_email' => get_option( 'admin_email' ), 'colors' => UnitMap_Data::default_colors() ), $p['settings'] ),
		'levels'   => $levels,
	);
	$clean = UnitMap_Data::sanitize( $data );
	if ( is_wp_error( $clean ) ) {
		return $clean;
	}
	$plan = wp_insert_post( array( 'post_type' => 'unitmap_plan', 'post_title' => $p['title'], 'post_status' => 'publish' ) );
	update_post_meta( $plan, '_unitmap_data', wp_slash( wp_json_encode( $clean, JSON_UNESCAPED_UNICODE ) ) );

	$he    = 'he' === $lang;
	$intro = $he
		? 'זהו פרויקט לדוגמה בלבד (לא נכס אמיתי). רחפו מעל יחידה כדי לראות סטטוס ומחיר, ולחצו עליה לפרטים ולשליחת פנייה.'
		: 'This is sample data, not a live listing. Hover a unit to see its status and price, then click it for details and an enquiry form.';
	$content = '<!-- wp:paragraph --><p>' . esc_html( $intro ) . '</p><!-- /wp:paragraph -->'
		. "\n" . '<!-- wp:group {"align":"wide","layout":{"type":"constrained","contentSize":"1000px"}} --><div class="wp-block-group alignwide">'
		. "\n" . '<!-- wp:shortcode -->[unitmap_map id="' . $plan . '"]<!-- /wp:shortcode -->'
		. "\n" . '</div><!-- /wp:group -->';
	$page = wp_insert_post( array( 'post_type' => 'page', 'post_title' => $p['title'], 'post_name' => 'sample-project', 'post_status' => 'publish', 'post_content' => $content ) );
	update_option( 'blogname', $he ? 'חצר הנמל' : 'Harbor Court' );
	update_option( 'blogdescription', $he ? 'פרויקט לדוגמה — הדגמה של UnitMap' : 'Sample project — UnitMap demo' );
	update_option( 'show_on_front', 'page' );
	update_option( 'page_on_front', $page );
	update_option( 'permalink_structure', '/%postname%/' );
	flush_rewrite_rules( false );
	return array( 'plan' => $plan, 'page' => $page, 'images' => array_values( $images ) );
}
