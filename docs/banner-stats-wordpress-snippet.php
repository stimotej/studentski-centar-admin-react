<?php
/**
 * WordPress Code Snippets plugin snippet: banner statistics.
 *
 * Logs every time a homepage banner on studentski-centar-zagreb is seen,
 * clicked or closed — one row per event in {prefix}sc_banner_events.
 *
 * What a row holds, and nothing else:
 *   created_at    when it happened, site time (Europe/Zagreb)
 *   banner        which creative, e.g. "otp-paket-young"
 *   event         view | click | close
 *   screen_width  the visitor's viewport width in CSS pixels, e.g. 390
 *   user_agent    the browser's User-Agent string, cut to 255 characters
 * No IP address, cookie or visitor ID is stored, so rows cannot be tied to a
 * person or to each other.
 *
 * Rows older than sc_banner_stats_retention() are deleted once a day, so the
 * table holds about a year of events and stops growing.
 *
 * Endpoints:
 *   POST /wp-json/sc/v1/banner-stats   { banner, event, screen_width, user_agent }   secret header only
 *   GET  /wp-json/sc/v1/banner-stats?from=YYYY-MM-DD&to=YYYY-MM-DD                 editors
 *
 * The GET report is shown in this admin at /pocetna-stranica/statistika-bannera.
 *
 * The secret below is a placeholder. The live snippet in WordPress holds the
 * real value, which must equal BANNER_STATS_SECRET on the public site's
 * server. Never commit the real one.
 */

if (!function_exists('sc_banner_stats_secret')) {
    function sc_banner_stats_secret() {
        return 'CHANGE_ME';
    }
}

if (!function_exists('sc_banner_stats_retention')) {
    function sc_banner_stats_retention() {
        // 13 months: a full year of reporting, plus the month being closed.
        return '-13 months';
    }
}

if (!function_exists('sc_banner_stats_events')) {
    function sc_banner_stats_events() {
        return array('view', 'click', 'close');
    }
}

if (!function_exists('sc_banner_stats_table')) {
    function sc_banner_stats_table() {
        global $wpdb;
        return $wpdb->prefix . 'sc_banner_events';
    }
}

if (!function_exists('sc_banner_stats_install')) {
    function sc_banner_stats_install() {
        $version = '3';
        if (get_option('sc_banner_stats_db_version') === $version) {
            return;
        }

        global $wpdb;
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';

        $table = sc_banner_stats_table();
        $charset = $wpdb->get_charset_collate();

        // dbDelta is picky: two spaces after PRIMARY KEY, one column per line.
        dbDelta("CREATE TABLE {$table} (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  created_at datetime NOT NULL,
  banner varchar(40) NOT NULL,
  event varchar(16) NOT NULL,
  screen_width smallint unsigned NOT NULL DEFAULT 0,
  user_agent varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  KEY created_at (created_at),
  KEY banner_created_at (banner,created_at)
) {$charset};");

        // Version 2 stored a device label instead of the width. dbDelta adds
        // columns but never drops them, and that one is NOT NULL without a
        // default, so it would make every insert fail.
        if ($wpdb->get_var("SHOW COLUMNS FROM {$table} LIKE 'device'")) {
            $wpdb->query("ALTER TABLE {$table} DROP COLUMN device");
        }

        update_option('sc_banner_stats_db_version', $version);
    }
}
add_action('init', 'sc_banner_stats_install');

if (!function_exists('sc_banner_stats_prune')) {
    function sc_banner_stats_prune() {
        global $wpdb;
        $table = sc_banner_stats_table();
        $cutoff = wp_date('Y-m-d H:i:s', strtotime(sc_banner_stats_retention()));

        $wpdb->query($wpdb->prepare("DELETE FROM {$table} WHERE created_at < %s", $cutoff));
    }
}
add_action('sc_banner_stats_prune', 'sc_banner_stats_prune');

add_action('init', function() {
    if (!wp_next_scheduled('sc_banner_stats_prune')) {
        wp_schedule_event(time(), 'daily', 'sc_banner_stats_prune');
    }
});

if (!function_exists('sc_banner_stats_can_write')) {
    function sc_banner_stats_can_write($request) {
        $secret = sc_banner_stats_secret();
        $given = (string) $request->get_header('x-sc-stats-secret');

        return $secret !== 'CHANGE_ME' && $given !== '' && hash_equals($secret, $given);
    }
}

if (!function_exists('sc_banner_stats_can_read')) {
    function sc_banner_stats_can_read() {
        return current_user_can('edit_posts');
    }
}

if (!function_exists('sc_banner_stats_record')) {
    function sc_banner_stats_record($request) {
        $banner = (string) $request->get_param('banner');
        $event = (string) $request->get_param('event');
        $screen_width = $request->get_param('screen_width');
        $user_agent = sanitize_text_field((string) $request->get_param('user_agent'));

        if (
            !preg_match('/^[a-z0-9-]{1,40}$/', $banner) ||
            !in_array($event, sc_banner_stats_events(), true) ||
            !is_numeric($screen_width) ||
            (int) $screen_width < 1 ||
            (int) $screen_width > 10000
        ) {
            return new WP_Error('invalid', 'Invalid banner, event or screen width.', array('status' => 400));
        }

        global $wpdb;
        $wpdb->insert(sc_banner_stats_table(), array(
            'created_at' => current_time('mysql'),
            'banner' => $banner,
            'event' => $event,
            'screen_width' => (int) $screen_width,
            'user_agent' => mb_substr($user_agent, 0, 255),
        ));

        return new WP_REST_Response(null, 204);
    }
}

if (!function_exists('sc_banner_stats_report')) {
    function sc_banner_stats_report($request) {
        $is_date = function ($value) {
            return is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value);
        };

        $to = $request->get_param('to');
        $from = $request->get_param('from');
        $to = $is_date($to) ? $to : wp_date('Y-m-d');
        $from = $is_date($from) ? $from : wp_date('Y-m-d', strtotime($to . ' -29 days'));
        $start = $from . ' 00:00:00';
        $end = $to . ' 23:59:59';

        global $wpdb;
        $table = sc_banner_stats_table();

        // The stored width is exact; these buckets are only for the report and
        // can be changed here without touching the data. 768 and 1024 are
        // Tailwind's md and lg, which the banner's layout switches on.
        $grouped = $wpdb->get_results($wpdb->prepare(
            "SELECT banner, event, COUNT(*) AS count,
                    CASE WHEN screen_width < 768 THEN 'mobile'
                         WHEN screen_width < 1024 THEN 'tablet'
                         ELSE 'desktop' END AS device
             FROM {$table}
             WHERE created_at BETWEEN %s AND %s
             GROUP BY banner, device, event",
            $start,
            $end
        ), ARRAY_A);

        $daily = $wpdb->get_results($wpdb->prepare(
            "SELECT DATE(created_at) AS day, banner, event, COUNT(*) AS count FROM {$table}
             WHERE created_at BETWEEN %s AND %s
             GROUP BY day, banner, event
             ORDER BY day DESC, banner, event",
            $start,
            $end
        ), ARRAY_A);

        $recent = $wpdb->get_results($wpdb->prepare(
            "SELECT created_at, banner, event, screen_width, user_agent FROM {$table}
             WHERE created_at BETWEEN %s AND %s
             ORDER BY id DESC
             LIMIT 100",
            $start,
            $end
        ), ARRAY_A);

        $empty = array('view' => 0, 'click' => 0, 'close' => 0);
        $totals = array();
        $by_device = array();
        foreach ($grouped as $row) {
            $count = (int) $row['count'];
            $banner = $row['banner'];
            $key = $banner . '|' . $row['device'];

            if (!isset($totals[$banner])) {
                $totals[$banner] = array('banner' => $banner) + $empty;
            }
            if (!isset($by_device[$key])) {
                $by_device[$key] = array('banner' => $banner, 'device' => $row['device']) + $empty;
            }
            $totals[$banner][$row['event']] += $count;
            $by_device[$key][$row['event']] += $count;
        }

        // Click-through rate in percent, the number advertisers ask for.
        $with_ctr = function ($item) {
            $item['ctr'] = $item['view'] > 0 ? round($item['click'] / $item['view'] * 100, 2) : 0;
            return $item;
        };

        foreach ($daily as &$row) {
            $row['count'] = (int) $row['count'];
        }
        unset($row);

        foreach ($recent as &$row) {
            $row['screen_width'] = (int) $row['screen_width'];
        }
        unset($row);

        return new WP_REST_Response(array(
            'data' => array(
                'from' => $from,
                'to' => $to,
                'totals' => array_map($with_ctr, array_values($totals)),
                'by_device' => array_map($with_ctr, array_values($by_device)),
                'daily' => $daily,
                'recent' => $recent,
            ),
        ), 200);
    }
}

add_action('rest_api_init', function() {
    register_rest_route('sc/v1', '/banner-stats', array(
        array(
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => 'sc_banner_stats_record',
            'permission_callback' => 'sc_banner_stats_can_write',
        ),
        array(
            'methods' => WP_REST_Server::READABLE,
            'callback' => 'sc_banner_stats_report',
            'permission_callback' => 'sc_banner_stats_can_read',
        ),
    ));
});
