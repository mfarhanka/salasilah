const svgNamespace = 'http://www.w3.org/2000/svg';

const svg = document.getElementById('circle-tree');
const canvas = document.getElementById('tree-canvas');
const statusElement = document.getElementById('tree-status');
const toolbarButtons = document.querySelectorAll('[data-action]');
const treeData = window.circleTreeDemoData;
const nodeModal = document.getElementById('node-modal');
const nodeModalTitle = document.getElementById('node-modal-title');
const nodeModalMeta = document.getElementById('node-modal-meta');
const nodeModalClose = document.getElementById('node-modal-close');
const modalPreview = document.getElementById('modal-preview');
const modalActionButtons = document.querySelectorAll('[data-form-target]');
const modalForms = document.querySelectorAll('.demo-form-panel');

const viewportState = {
    scale: 1,
    translateX: 0,
    translateY: 0,
    minScale: 0.35,
    maxScale: 2.8,
};

const dragState = {
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
};

let activeNodeRecord = null;

function createSvgElement(tagName, attributes = {}) {
    const element = document.createElementNS(svgNamespace, tagName);

    Object.entries(attributes).forEach(([key, value]) => {
        element.setAttribute(key, String(value));
    });

    return element;
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function setActiveForm(panelName) {
    modalActionButtons.forEach((button) => {
        button.classList.toggle('active', button.dataset.formTarget === panelName);
    });

    modalForms.forEach((form) => {
        form.classList.toggle('active', form.dataset.formPanel === panelName);
    });
}

function getNodeMetaText(nodeRecord) {
    const parts = [nodeRecord.roleLabel, nodeRecord.gender, nodeRecord.year].filter(Boolean);
    return parts.join(' • ') || 'Family member';
}

function openNodeModal(nodeRecord, preferredPanel = 'parent') {
    activeNodeRecord = nodeRecord;
    nodeModalTitle.textContent = nodeRecord.name;
    nodeModalMeta.textContent = getNodeMetaText(nodeRecord);

    modalForms.forEach((form) => {
        form.reset();
        const targetInput = form.querySelector('input[name="target_name"]');
        if (targetInput) {
            targetInput.value = nodeRecord.name;
        }
    });

    modalPreview.hidden = true;
    modalPreview.innerHTML = '';
    setActiveForm(preferredPanel);
    nodeModal.hidden = false;
    document.body.style.overflow = 'hidden';
}

function closeNodeModal() {
    activeNodeRecord = null;
    nodeModal.hidden = true;
    modalPreview.hidden = true;
    modalPreview.innerHTML = '';
    document.body.style.overflow = '';
}

function attachNodeInteraction(group, nodeRecord, preferredPanel = 'parent') {
    group.dataset.nodeName = nodeRecord.name;
    group.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
    });
    group.addEventListener('click', (event) => {
        event.stopPropagation();
        openNodeModal(nodeRecord, preferredPanel);
    });
}

function updateNodeTransforms() {
    const fixedSizeScale = 1 / viewportState.scale;
    const nodeGroups = svg.querySelectorAll('.tree-node');

    nodeGroups.forEach((group) => {
        const x = Number(group.dataset.x || 0);
        const y = Number(group.dataset.y || 0);
        group.setAttribute('transform', `translate(${x} ${y}) scale(${fixedSizeScale})`);
    });
}

function getLeafCount(node) {
    if (!node.children || node.children.length === 0) {
        return 1;
    }

    return node.children.reduce((total, child) => total + getLeafCount(child), 0);
}

function annotateTree(node, depth = 0) {
    node.depth = depth;
    node.leafCount = getLeafCount(node);
    node.children.forEach((child) => annotateTree(child, depth + 1));
}

function getTreeDepth(node) {
    if (!node.children || node.children.length === 0) {
        return node.depth;
    }

    return Math.max(...node.children.map((child) => getTreeDepth(child)));
}

function polarToCartesian(radius, angle) {
    return {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
    };
}

function assignPositions(node, startAngle, endAngle, spacing) {
    node.angle = (startAngle + endAngle) / 2;
    node.radius = node.depth * spacing;

    const position = polarToCartesian(node.radius, node.angle);
    node.x = position.x;
    node.y = position.y;

    let currentAngle = startAngle;
    node.children.forEach((child) => {
        const portion = (endAngle - startAngle) * (child.leafCount / node.leafCount);
        assignPositions(child, currentAngle, currentAngle + portion, spacing);
        currentAngle += portion;
    });
}

function collectNodes(node, output = []) {
    output.push(node);
    node.children.forEach((child) => collectNodes(child, output));
    return output;
}

function describeNode(node) {
    const details = [node.gender, node.year].filter(Boolean).join(' • ');
    return details || 'Family member';
}

function renderGenerationRings(layer, maxDepth, spacing) {
    for (let generation = 1; generation <= maxDepth; generation += 1) {
        const radius = generation * spacing;
        const ring = createSvgElement('circle', {
            class: 'generation-ring',
            cx: 0,
            cy: 0,
            r: radius,
        });

        const label = createSvgElement('text', {
            class: 'generation-label',
            x: 0,
            y: -radius + 18,
        });
        label.textContent = `Gen ${generation + 1}`;

        layer.append(ring, label);
    }
}

function renderLinks(layer, nodes) {
    nodes.forEach((node) => {
        node.children.forEach((child) => {
            const path = createSvgElement('path', {
                class: 'tree-link',
                d: `M ${node.x} ${node.y} L ${child.x} ${child.y}`,
            });
            layer.appendChild(path);
        });
    });
}

function renderSpouse(layer, node) {
    if (!node.spouse) {
        return;
    }

    const normalAngle = node.angle + (Math.PI / 2);
    const offset = node.depth === 0 ? 96 : 62;
    const spouseX = node.x + Math.cos(normalAngle) * offset;
    const spouseY = node.y + Math.sin(normalAngle) * offset;

    const link = createSvgElement('path', {
        class: 'spouse-link',
        d: `M ${node.x} ${node.y} L ${spouseX} ${spouseY}`,
    });
    layer.appendChild(link);

    const group = createSvgElement('g', {
        class: 'tree-node spouse-node',
    });
    group.dataset.x = String(spouseX);
    group.dataset.y = String(spouseY);

    const circle = createSvgElement('circle', {
        class: `tree-node-circle ${node.gender === 'Female' ? 'male' : 'female'}`,
        cx: 0,
        cy: 0,
        r: 24,
    });

    const label = createSvgElement('text', {
        class: 'tree-node-label',
        x: 0,
        y: -34,
    });
    label.textContent = node.spouse.name;

    const subtitle = createSvgElement('text', {
        class: 'tree-node-subtitle',
        x: 0,
        y: 44,
    });
    subtitle.textContent = ['Spouse', node.spouse.year].filter(Boolean).join(' • ');

    group.append(circle, label, subtitle);
    attachNodeInteraction(group, {
        name: node.spouse.name,
        gender: node.gender === 'Female' ? 'Male' : 'Female',
        year: node.spouse.year,
        roleLabel: 'Spouse node',
    }, 'child');
    layer.appendChild(group);
}

function renderNodes(layer, nodes) {
    nodes.forEach((node) => {
        const group = createSvgElement('g', {
            class: 'tree-node',
        });
        group.dataset.x = String(node.x);
        group.dataset.y = String(node.y);

        const circleClass = node.depth === 0
            ? 'tree-node-circle root'
            : `tree-node-circle ${node.gender === 'Female' ? 'female' : 'male'}`;

        const circle = createSvgElement('circle', {
            class: circleClass,
            cx: 0,
            cy: 0,
            r: node.depth === 0 ? 34 : 28,
        });

        const label = createSvgElement('text', {
            class: 'tree-node-label',
            x: 0,
            y: -42,
        });
        label.textContent = node.name;

        const subtitle = createSvgElement('text', {
            class: 'tree-node-subtitle',
            x: 0,
            y: 50,
        });
        subtitle.textContent = describeNode(node);

        group.append(circle, label, subtitle);
        attachNodeInteraction(group, {
            id: node.id,
            name: node.name,
            gender: node.gender,
            year: node.year,
            roleLabel: node.depth === 0 ? 'Root person' : `Generation ${node.depth + 1}`,
        });
        layer.appendChild(group);
        renderSpouse(layer, node);
    });
}

function getLayoutBounds(nodes) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    nodes.forEach((node) => {
        minX = Math.min(minX, node.x - 120);
        maxX = Math.max(maxX, node.x + 120);
        minY = Math.min(minY, node.y - 70);
        maxY = Math.max(maxY, node.y + 80);

        if (node.spouse) {
            const normalAngle = node.angle + (Math.PI / 2);
            const offset = node.depth === 0 ? 96 : 62;
            const spouseX = node.x + Math.cos(normalAngle) * offset;
            const spouseY = node.y + Math.sin(normalAngle) * offset;

            minX = Math.min(minX, spouseX - 120);
            maxX = Math.max(maxX, spouseX + 120);
            minY = Math.min(minY, spouseY - 70);
            maxY = Math.max(maxY, spouseY + 80);
        }
    });

    return {
        width: maxX - minX,
        height: maxY - minY,
    };
}

function updateTransform() {
    const viewport = svg.querySelector('[data-role="viewport"]');
    if (!viewport) {
        return;
    }

    const rect = canvas.getBoundingClientRect();
    viewport.setAttribute(
        'transform',
        `translate(${(rect.width / 2) + viewportState.translateX} ${(rect.height / 2) + viewportState.translateY}) scale(${viewportState.scale})`
    );

    updateNodeTransforms();

    statusElement.textContent = `Scale ${viewportState.scale.toFixed(2)}x. Drag to pan, scroll to zoom.`;
}

function clampScale(nextScale) {
    return Math.max(viewportState.minScale, Math.min(viewportState.maxScale, nextScale));
}

function zoomAroundPoint(factor, originX, originY) {
    const previousScale = viewportState.scale;
    const nextScale = clampScale(previousScale * factor);
    if (nextScale === previousScale) {
        return;
    }

    const rect = canvas.getBoundingClientRect();
    const offsetX = originX - (rect.width / 2);
    const offsetY = originY - (rect.height / 2);
    const ratio = nextScale / previousScale;

    viewportState.translateX = offsetX - ((offsetX - viewportState.translateX) * ratio);
    viewportState.translateY = offsetY - ((offsetY - viewportState.translateY) * ratio);
    viewportState.scale = nextScale;
    updateTransform();
}

function fitLayout(bounds) {
    const rect = canvas.getBoundingClientRect();
    const widthScale = rect.width / bounds.width;
    const heightScale = rect.height / bounds.height;
    viewportState.scale = clampScale(Math.min(widthScale, heightScale) * 0.82);
    viewportState.translateX = 0;
    viewportState.translateY = 0;
    updateTransform();
}

function renderTree() {
    if (!svg || !canvas || !treeData) {
        return;
    }

    annotateTree(treeData);
    const maxDepth = getTreeDepth(treeData);
    const spacing = 170;
    assignPositions(treeData, -Math.PI / 2, (Math.PI * 3) / 2, spacing);
    const nodes = collectNodes(treeData);

    svg.replaceChildren();
    const rect = canvas.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);

    const viewport = createSvgElement('g', { 'data-role': 'viewport' });
    const ringLayer = createSvgElement('g');
    const linkLayer = createSvgElement('g');
    const nodeLayer = createSvgElement('g');

    renderGenerationRings(ringLayer, maxDepth, spacing);
    renderLinks(linkLayer, nodes);
    renderNodes(nodeLayer, nodes);

    viewport.append(ringLayer, linkLayer, nodeLayer);
    svg.appendChild(viewport);

    const bounds = getLayoutBounds(nodes);
    fitLayout(bounds);
    statusElement.textContent = `${nodes.length} people across ${maxDepth + 1} generations.`;
}

function handleToolbarAction(event) {
    const action = event.currentTarget.dataset.action;
    const rect = canvas.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    if (action === 'zoom-in') {
        zoomAroundPoint(1.18, centerX, centerY);
        return;
    }

    if (action === 'zoom-out') {
        zoomAroundPoint(1 / 1.18, centerX, centerY);
        return;
    }

    if (action === 'reset') {
        viewportState.scale = 1;
        viewportState.translateX = 0;
        viewportState.translateY = 0;
        updateTransform();
        return;
    }

    if (action === 'fit') {
        renderTree();
        return;
    }

    if (action === 'fullscreen') {
        toggleFullscreen();
    }
}

async function toggleFullscreen() {
    if (!document.fullscreenEnabled) {
        statusElement.textContent = 'Fullscreen is not available in this browser.';
        return;
    }

    if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
    }

    await canvas.requestFullscreen();
}

function syncFullscreenState() {
    const fullscreenButton = document.querySelector('[data-action="fullscreen"]');
    if (!fullscreenButton) {
        return;
    }

    fullscreenButton.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
}

function startDrag(event) {
    dragState.active = true;
    dragState.startX = event.clientX;
    dragState.startY = event.clientY;
    dragState.originX = viewportState.translateX;
    dragState.originY = viewportState.translateY;
    canvas.classList.add('is-dragging');
}

function updateDrag(event) {
    if (!dragState.active) {
        return;
    }

    viewportState.translateX = dragState.originX + (event.clientX - dragState.startX);
    viewportState.translateY = dragState.originY + (event.clientY - dragState.startY);
    updateTransform();
}

function endDrag() {
    dragState.active = false;
    canvas.classList.remove('is-dragging');
}

function handleWheel(event) {
    event.preventDefault();
    const direction = event.deltaY > 0 ? (1 / 1.12) : 1.12;
    zoomAroundPoint(direction, event.offsetX, event.offsetY);
}

function handleModalActionSwitch(event) {
    setActiveForm(event.currentTarget.dataset.formTarget);
}

function handleModalFormSubmit(event) {
    event.preventDefault();
    if (!activeNodeRecord) {
        return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    const actionType = form.dataset.formPanel;
    const name = formData.get('full_name');
    const targetName = formData.get('target_name');
    const year = formData.get('birth_year');

    modalPreview.hidden = false;
    modalPreview.innerHTML = `Sample only: would add <strong>${escapeHtml(String(name || 'Unnamed person'))}</strong> as <strong>${escapeHtml(actionType)}</strong> for <strong>${escapeHtml(String(targetName || activeNodeRecord.name))}</strong>${year ? ` with year ${escapeHtml(String(year))}` : ''}.`;
}

function handleModalClick(event) {
    const target = event.target;
    if (target instanceof HTMLElement && target.dataset.closeModal === 'true') {
        closeNodeModal();
    }
}

function handleKeydown(event) {
    if (event.key === 'Escape' && !nodeModal.hidden) {
        closeNodeModal();
    }
}

toolbarButtons.forEach((button) => {
    button.addEventListener('click', handleToolbarAction);
});

modalActionButtons.forEach((button) => {
    button.addEventListener('click', handleModalActionSwitch);
});

modalForms.forEach((form) => {
    form.addEventListener('submit', handleModalFormSubmit);
});

nodeModalClose?.addEventListener('click', closeNodeModal);
nodeModal?.addEventListener('click', handleModalClick);

canvas?.addEventListener('pointerdown', startDrag);
window.addEventListener('pointermove', updateDrag);
window.addEventListener('pointerup', endDrag);
canvas?.addEventListener('pointerleave', endDrag);
canvas?.addEventListener('wheel', handleWheel, { passive: false });
document.addEventListener('fullscreenchange', syncFullscreenState);
window.addEventListener('keydown', handleKeydown);
window.addEventListener('resize', renderTree);

renderTree();
syncFullscreenState();