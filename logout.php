<?php
declare(strict_types=1);

require __DIR__ . '/includes/app.php';

$user = current_user();
if ($user) {
    log_activity((int) $user['id'], 'logout', 'user', (int) $user['id']);
}

logout_user();
redirect(app_url('login.php'));
