<?php
declare(strict_types=1);

require __DIR__ . '/includes/app.php';

$sampleTree = [
    'id' => 1,
    'name' => 'Ahmad Rahman',
    'gender' => 'Male',
    'year' => '1948',
    'spouse' => [
        'name' => 'Zaharah Osman',
        'year' => '1951',
    ],
    'children' => [
        [
            'id' => 2,
            'name' => 'Farid Ahmad',
            'gender' => 'Male',
            'year' => '1972',
            'spouse' => [
                'name' => 'Nadia Salleh',
                'year' => '1974',
            ],
            'children' => [
                [
                    'id' => 5,
                    'name' => 'Iman Farid',
                    'gender' => 'Female',
                    'year' => '1998',
                    'children' => [],
                ],
                [
                    'id' => 6,
                    'name' => 'Hakim Farid',
                    'gender' => 'Male',
                    'year' => '2001',
                    'children' => [],
                ],
            ],
        ],
        [
            'id' => 3,
            'name' => 'Aida Ahmad',
            'gender' => 'Female',
            'year' => '1976',
            'spouse' => [
                'name' => 'Firdaus Ali',
                'year' => '1975',
            ],
            'children' => [
                [
                    'id' => 7,
                    'name' => 'Mika Aida',
                    'gender' => 'Male',
                    'year' => '2004',
                    'children' => [],
                ],
            ],
        ],
        [
            'id' => 4,
            'name' => 'Sara Ahmad',
            'gender' => 'Female',
            'year' => '1981',
            'children' => [
                [
                    'id' => 8,
                    'name' => 'Dina Sara',
                    'gender' => 'Female',
                    'year' => '2008',
                    'children' => [],
                ],
                [
                    'id' => 9,
                    'name' => 'Arif Sara',
                    'gender' => 'Male',
                    'year' => '2011',
                    'children' => [],
                ],
            ],
        ],
    ],
];
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= e(page_title('Circle Tree Sample')); ?></title>
    <link rel="stylesheet" href="<?= e(app_url('assets/tree-circle-sample.css')); ?>">
</head>
<body class="circle-demo-body">
    <main class="circle-demo-shell">
        <section class="circle-demo-copy">
            <p class="demo-eyebrow">Prototype</p>
            <h1>Circle Family Tree Sample</h1>
            <p class="demo-lead">This page is isolated from the current dashboard. It uses fixed sample data to test a radial tree layout with circles, connector lines, and zoom controls before wiring it to real family records.</p>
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
                        <p class="form-copy">Update the selected person or spouse directly in this sample tree.</p>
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
                                Birth year
                                <input type="text" name="birth_year" placeholder="Example: 1978">
                            </label>
                            <label>
                                Notes
                                <input type="text" name="notes" placeholder="Optional note">
                            </label>
                        </div>
                        <button type="submit" class="toolbar-button">Save changes</button>
                    </form>

                    <form class="demo-form-panel" data-form-panel="parent">
                        <h3>Add upper level</h3>
                        <p class="form-copy">Insert a new parent directly above the selected person in this sample tree.</p>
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
                                Birth year
                                <input type="text" name="birth_year" placeholder="Example: 1940">
                            </label>
                            <label>
                                Notes
                                <input type="text" name="notes" placeholder="Optional branch note">
                            </label>
                        </div>
                        <button type="submit" class="toolbar-button">Add upper level</button>
                    </form>

                    <form class="demo-form-panel" data-form-panel="spouse">
                        <h3>Add spouse</h3>
                        <p class="form-copy">Create or replace a spouse record linked to the selected person.</p>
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
                                Birth year
                                <input type="text" name="birth_year" placeholder="Example: 1978">
                            </label>
                            <label>
                                Notes
                                <input type="text" name="notes" placeholder="Optional spouse note">
                            </label>
                        </div>
                        <button type="submit" class="toolbar-button">Save spouse</button>
                    </form>

                    <form class="demo-form-panel" data-form-panel="child">
                        <h3>Add child</h3>
                        <p class="form-copy">Add a new child directly below the selected person.</p>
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
                                Birth year
                                <input type="text" name="birth_year" placeholder="Example: 2014">
                            </label>
                            <label>
                                Notes
                                <input type="text" name="notes" placeholder="Optional branch note">
                            </label>
                        </div>
                        <button type="submit" class="toolbar-button">Add child</button>
                    </form>

                    <form class="demo-form-panel" data-form-panel="delete">
                        <h3>Delete from sample tree</h3>
                        <p class="form-copy" id="delete-form-copy">Remove the selected item from the sample tree.</p>
                        <button type="submit" class="toolbar-button danger">Delete selected item</button>
                    </form>
                </div>

                <div id="modal-preview" class="modal-preview" hidden></div>
            </section>
        </div>
    </main>

    <script>
        window.circleTreeDemoData = <?= json_encode($sampleTree, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT); ?>;
    </script>
    <script src="<?= e(app_url('assets/tree-circle-sample.js')); ?>" defer></script>
</body>
</html>