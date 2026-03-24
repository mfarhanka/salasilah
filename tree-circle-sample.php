<?php
declare(strict_types=1);

require __DIR__ . '/includes/app.php';

$user = require_login();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= e(page_title('Circle Tree')); ?></title>
    <meta name="csrf-token" content="<?= e(csrf_token()); ?>">
    <link rel="stylesheet" href="<?= e(app_url('assets/tree-circle-sample.css')); ?>">
</head>
<body class="circle-demo-body">
    <main class="circle-demo-shell">
        <section class="circle-demo-copy">
            <p class="demo-eyebrow">Live View</p>
            <h1>Circle Family Tree</h1>
            <p class="demo-lead">This page stays visually isolated from the existing dashboard, but it now reads and saves real family records through the same application API.</p>
            <div class="demo-actions">
                <a class="demo-link" href="<?= e(app_url('dashboard.php')); ?>">Back to dashboard</a>
                <a class="demo-link muted" href="<?= e(app_url('index.php')); ?>">Home</a>
            </div>
        </section>

        <section class="circle-demo-stage">
            <div class="stage-toolbar">
                <div class="toolbar-group">
                    <button type="button" class="toolbar-button" data-action="zoom-in">Zoom in</button>
                    <button type="button" class="toolbar-button" data-action="zoom-out">Zoom out</button>
                    <button type="button" class="toolbar-button" data-action="fit">Fit</button>
                    <button type="button" class="toolbar-button" data-action="reset">Reset</button>
                    <button type="button" class="toolbar-button" data-action="fullscreen">Full screen</button>
                </div>
                <p class="stage-hint">Scroll to zoom. Drag the canvas to pan.</p>
            </div>

            <div class="tree-canvas-card">
                <div class="tree-canvas" id="tree-canvas">
                    <svg id="circle-tree" class="circle-tree" aria-label="Sample circular family tree" role="img"></svg>
                </div>
                <aside class="tree-legend">
                    <h2>How to read</h2>
                    <ul>
                        <li>Center node is the family root.</li>
                        <li>Each ring is one generation outward.</li>
                        <li>Solid lines link parent to child.</li>
                        <li>Dashed lines show spouse links.</li>
                    </ul>
                    <p class="tree-status-hint">Only editable branches can be changed here.</p>
                    <div class="legend-swatch-row">
                        <span class="legend-swatch root"></span>
                        <span>Root</span>
                    </div>
                    <div class="legend-swatch-row">
                        <span class="legend-swatch female"></span>
                        <span>Female</span>
                    </div>
                    <div class="legend-swatch-row">
                        <span class="legend-swatch male"></span>
                        <span>Male</span>
                    </div>
                    <p id="tree-status" class="tree-status">Preparing sample tree...</p>
                </aside>
            </div>
        </section>

        <div class="demo-modal" id="node-modal" hidden>
            <div class="demo-modal-backdrop" data-close-modal="true"></div>
            <section class="demo-modal-dialog" aria-modal="true" aria-labelledby="node-modal-title" role="dialog">
                <div class="demo-modal-header">
                    <div>
                        <p class="demo-eyebrow">Node action</p>
                        <h2 id="node-modal-title">Manage family member</h2>
                        <p id="node-modal-meta" class="modal-meta">Choose a sample action for this node.</p>
                    </div>
                    <button type="button" class="modal-close" id="node-modal-close" aria-label="Close dialog">Close</button>
                </div>

                <div class="modal-action-switcher">
                    <button type="button" class="modal-action-button active" data-form-target="edit">Edit</button>
                    <button type="button" class="modal-action-button" data-form-target="parent">Add upper level</button>
                    <button type="button" class="modal-action-button" data-form-target="spouse">Add spouse</button>
                    <button type="button" class="modal-action-button" data-form-target="child">Add child</button>
                    <button type="button" class="modal-action-button danger" data-form-target="delete">Delete</button>
                </div>

                <div class="modal-form-stack">
                    <form class="demo-form-panel active" data-form-panel="edit">
                        <h3>Edit family member</h3>
                        <p class="form-copy">Update the selected person or spouse and save it immediately to the live tree.</p>
                        <div class="modal-form-grid">
                            <label>
                                Full name
                                <input type="text" name="full_name" placeholder="Example: Ahmad Rahman" required>
                            </label>
                            <label>
                                Gender
                                <select name="gender">
                                    <option value="Male">Male</option>
                                    <option value="Female">Female</option>
                                </select>
                            </label>
                            <label>
                                Birth date
                                <input type="date" name="birth_date">
                            </label>
                            <label>
                                Place of birth
                                <input type="text" name="place_of_birth" placeholder="Example: Johor Bahru">
                            </label>
                            <label class="form-span-2">
                                Notes
                                <input type="text" name="notes" placeholder="Optional note">
                            </label>
                        </div>
                        <button type="submit" class="toolbar-button">Save changes</button>
                    </form>

                    <form class="demo-form-panel" data-form-panel="parent">
                        <h3>Add upper level</h3>
                        <p class="form-copy">Insert a new parent directly above the selected person and save it to the live tree.</p>
                        <div class="modal-form-grid">
                            <label>
                                Parent full name
                                <input type="text" name="full_name" placeholder="Example: Abdul Karim" required>
                            </label>
                            <label>
                                Relationship
                                <select name="relationship">
                                    <option value="father">Father</option>
                                    <option value="mother">Mother</option>
                                    <option value="guardian">Guardian</option>
                                </select>
                            </label>
                            <label>
                                Birth date
                                <input type="date" name="birth_date">
                            </label>
                            <label>
                                Place of birth
                                <input type="text" name="place_of_birth" placeholder="Example: Kuala Lumpur">
                            </label>
                            <label class="form-span-2">
                                Notes
                                <input type="text" name="notes" placeholder="Optional branch note">
                            </label>
                        </div>
                        <button type="submit" class="toolbar-button">Add upper level</button>
                    </form>

                    <form class="demo-form-panel" data-form-panel="spouse">
                        <h3>Add spouse</h3>
                        <p class="form-copy">Create or update the spouse linked to the selected person in the live tree.</p>
                        <div class="modal-form-grid">
                            <label>
                                Spouse full name
                                <input type="text" name="full_name" placeholder="Example: Nur Aisyah" required>
                            </label>
                            <label>
                                Gender
                                <select name="gender">
                                    <option value="Female">Female</option>
                                    <option value="Male">Male</option>
                                </select>
                            </label>
                            <label>
                                Birth date
                                <input type="date" name="birth_date">
                            </label>
                            <label>
                                Place of birth
                                <input type="text" name="place_of_birth" placeholder="Example: Ipoh">
                            </label>
                            <label class="form-span-2">
                                Notes
                                <input type="text" name="notes" placeholder="Optional spouse note">
                            </label>
                        </div>
                        <button type="submit" class="toolbar-button">Save spouse</button>
                    </form>

                    <form class="demo-form-panel" data-form-panel="child">
                        <h3>Add child</h3>
                        <p class="form-copy">Add a new child directly below the selected person and save it to the live tree.</p>
                        <div class="modal-form-grid">
                            <label>
                                Child full name
                                <input type="text" name="full_name" placeholder="Example: Alya Rahman" required>
                            </label>
                            <label>
                                Gender
                                <select name="gender">
                                    <option value="Female">Female</option>
                                    <option value="Male">Male</option>
                                </select>
                            </label>
                            <label>
                                Birth date
                                <input type="date" name="birth_date">
                            </label>
                            <label>
                                Place of birth
                                <input type="text" name="place_of_birth" placeholder="Example: Shah Alam">
                            </label>
                            <label class="form-span-2">
                                Notes
                                <input type="text" name="notes" placeholder="Optional branch note">
                            </label>
                        </div>
                        <button type="submit" class="toolbar-button">Add child</button>
                    </form>

                    <form class="demo-form-panel" data-form-panel="delete">
                        <h3>Delete from live tree</h3>
                        <p class="form-copy" id="delete-form-copy">Remove the selected item from the live tree.</p>
                        <button type="submit" class="toolbar-button danger">Delete selected item</button>
                    </form>
                </div>

                <div id="modal-preview" class="modal-preview" hidden></div>
            </section>
        </div>
    </main>

    <script>
        window.circleTreeConfig = <?= json_encode([
            'apiUrl' => app_url('api.php'),
            'csrfToken' => csrf_token(),
            'currentUser' => [
                'id' => (int) $user['id'],
                'is_admin' => (int) $user['is_admin'],
                'name' => (string) $user['name'],
            ],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT); ?>;
    </script>
    <script src="<?= e(app_url('assets/tree-circle-sample.js')); ?>" defer></script>
</body>
</html>