<?php
declare(strict_types=1);

require __DIR__ . '/includes/app.php';

$token = trim((string) ($_GET['token'] ?? $_SESSION['pending_share_token'] ?? ''));

if ($token === '') {
    flash('error', 'Missing share token.');
    redirect(is_logged_in() ? app_url('dashboard.php') : app_url('login.php'));
}

$_SESSION['pending_share_token'] = $token;

if (!is_logged_in()) {
    flash('info', 'Log in or register to redeem this branch invitation.');
    redirect(app_url('login.php?token=' . urlencode($token)));
}

$user = require_login();
$pdo = db();
$shareLink = fetch_share_link($pdo, $token);

if (!$shareLink) {
    clear_pending_share_token();
    flash('error', 'This share link is invalid or no longer active.');
    redirect(app_url('dashboard.php'));
}

grant_branch_access($pdo, (int) $user['id'], (int) $shareLink['person_id'], (int) $shareLink['created_by'], (int) $shareLink['id']);
log_activity((int) $user['id'], 'share_link_redeemed', 'person', (int) $shareLink['person_id'], ['token' => $token]);
clear_pending_share_token();

flash('success', 'You can now continue the branch for ' . $shareLink['person_name'] . '.');
redirect(app_url('dashboard.php'));
