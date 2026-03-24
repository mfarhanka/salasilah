<?php
declare(strict_types=1);

require __DIR__ . '/includes/app.php';

redirect(is_logged_in() ? app_url('dashboard.php') : app_url('login.php'));
