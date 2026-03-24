const svgNamespace = 'http://www.w3.org/2000/svg';

const svg = document.getElementById('circle-tree');
const canvas = document.getElementById('tree-canvas');
const statusElement = document.getElementById('tree-status');
const toolbarButtons = document.querySelectorAll('[data-action]');
const initialTreeData = window.circleTreeDemoData;
const nodeModal = document.getElementById('node-modal');
const nodeModalTitle = document.getElementById('node-modal-title');
const nodeModalMeta = document.getElementById('node-modal-meta');
const nodeModalClose = document.getElementById('node-modal-close');
const modalPreview = document.getElementById('modal-preview');
const modalActionButtons = Array.from(document.querySelectorAll('[data-form-target]'));
const modalForms = Array.from(document.querySelectorAll('.demo-form-panel'));
const deleteFormCopy = document.getElementById('delete-form-copy');

const formPanels = {
    edit: document.querySelector('[data-form-panel="edit"]'),
    parent: document.querySelector('[data-form-panel="parent"]'),
    spouse: document.querySelector('[data-form-panel="spouse"]'),
    child: document.querySelector('[data-form-panel="child"]'),
    delete: document.querySelector('[data-form-panel="delete"]'),
};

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

const state = {
    tree: null,
    nextId: 1,
};

let activeNodeRecord = null;

function createSvgElement(tagName, attributes = {}) {
    const element = document.createElementNS(svgNamespace, tagName);

    Object.entries(attributes).forEach(([key, value]) => {
        element.setAttribute(key, String(value));
    });

    return element;
}

function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
}

function normalizeGender(value) {
    return String(value).toLowerCase() === 'female' ? 'Female' : 'Male';
}

function setStatus(message) {
    statusElement.textContent = message;
}

function showModalMessage(message, type = 'success') {
    modalPreview.hidden = false;
    modalPreview.classList.toggle('error', type === 'error');
    modalPreview.textContent = message;
}

function hideModalMessage() {
    modalPreview.hidden = true;
    modalPreview.classList.remove('error');
    modalPreview.textContent = '';
}

function getHighestPersonId(node) {
    if (!node) {
        return 0;
    }

    let highest = Number(node.id) || 0;

    node.children.forEach((child) => {
        highest = Math.max(highest, getHighestPersonId(child));
    });

    return highest;
}

function normalizeSpouse(spouse, personGender) {
    spouse.id = Number(spouse.id) || state.nextId++;
    spouse.name = String(spouse.name || 'Unnamed spouse').trim();
    spouse.gender = normalizeGender(spouse.gender || (personGender === 'Female' ? 'Male' : 'Female'));
    spouse.year = String(spouse.year || '').trim();
    spouse.notes = String(spouse.notes || '').trim();
}

function normalizeTree(node) {
    node.id = Number(node.id) || state.nextId++;
    node.name = String(node.name || 'Unnamed person').trim();
    node.gender = normalizeGender(node.gender);
    node.year = String(node.year || '').trim();
    node.notes = String(node.notes || '').trim();
    node.children = Array.isArray(node.children) ? node.children : [];

    if (node.spouse) {
        normalizeSpouse(node.spouse, node.gender);
    }

    node.children.forEach((child) => normalizeTree(child));
}

function initializeTreeState() {
    state.tree = deepClone(initialTreeData);
    state.nextId = getHighestPersonId(state.tree) + 1;
    normalizeTree(state.tree);
}

function findPersonRecord(personId, node = state.tree, parent = null) {
    if (!node) {
        return null;
    }

    if (node.id === personId) {
        return { person: node, parent };
    }

    for (const child of node.children) {
        const match = findPersonRecord(personId, child, node);
        if (match) {
            return match;
        }
    }

    return null;
}

function findSpouseOwner(spouseId, node = state.tree) {
    if (!node) {
        return null;
    }

    if (node.spouse && node.spouse.id === spouseId) {
        return node;
    }

    for (const child of node.children) {
        const match = findSpouseOwner(spouseId, child);
        if (match) {
            return match;
        }
    }

    return null;
}

function getActiveContext(record = activeNodeRecord) {
    if (!record) {
        return null;
    }

    if (record.type === 'spouse') {
        const owner = findSpouseOwner(record.spouseId);
        if (!owner || !owner.spouse) {
            return null;
        }

        return {
            type: 'spouse',
            owner,
            entity: owner.spouse,
        };
    }

    const match = findPersonRecord(record.personId);
    if (!match) {
        return null;
    }

    return {
        type: 'person',
        person: match.person,
        parent: match.parent,
        entity: match.person,
    };
}

function createPerson(payload) {
    return {
        id: state.nextId++,
        name: String(payload.full_name || 'Unnamed person').trim() || 'Unnamed person',
        gender: normalizeGender(payload.gender || 'Male'),
        year: String(payload.birth_year || '').trim(),
        notes: String(payload.notes || '').trim(),
        children: [],
    };
}

function createSpouse(payload, linkedPersonGender) {
    return {
        id: state.nextId++,
        name: String(payload.full_name || 'Unnamed spouse').trim() || 'Unnamed spouse',
        gender: normalizeGender(payload.gender || (linkedPersonGender === 'Female' ? 'Male' : 'Female')),
        year: String(payload.birth_year || '').trim(),
        notes: String(payload.notes || '').trim(),
    };
}

function setFormValue(form, name, value) {
    const field = form?.elements.namedItem(name);
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
        field.value = String(value || '');
    }
}

function getFormValue(formData, key) {
    return String(formData.get(key) || '').trim();
}

function setActiveForm(panelName) {
    modalActionButtons.forEach((button) => {
        button.classList.toggle('active', button.dataset.formTarget === panelName);
    });

    modalForms.forEach((form) => {
        form.classList.toggle('active', form.dataset.formPanel === panelName);
    });

    hideModalMessage();
}

function getNodeMetaText(nodeRecord) {
    const parts = [nodeRecord.roleLabel, nodeRecord.gender, nodeRecord.year].filter(Boolean);
    return parts.join(' • ') || 'Family member';
}

function syncActionAvailability(nodeRecord) {
    const actions = {
        edit: true,
        parent: nodeRecord.type === 'person',
        spouse: nodeRecord.type === 'person',
        child: nodeRecord.type === 'person',
        delete: true,
    };

    modalActionButtons.forEach((button) => {
        button.hidden = !actions[button.dataset.formTarget];
    });
}

function populateEditForm(context) {
    const heading = formPanels.edit.querySelector('h3');
    const copy = formPanels.edit.querySelector('.form-copy');
    const submitButton = formPanels.edit.querySelector('button[type="submit"]');
    const isSpouse = context.type === 'spouse';

    heading.textContent = isSpouse ? 'Edit spouse' : 'Edit family member';
    copy.textContent = isSpouse
        ? 'Update the selected spouse node directly in this sample tree.'
        : 'Update the selected person directly in this sample tree.';
    submitButton.textContent = isSpouse ? 'Save spouse changes' : 'Save changes';

    setFormValue(formPanels.edit, 'full_name', context.entity.name);
    setFormValue(formPanels.edit, 'gender', context.entity.gender);
    setFormValue(formPanels.edit, 'birth_year', context.entity.year);
    setFormValue(formPanels.edit, 'notes', context.entity.notes);
}

function populateParentForm() {
    formPanels.parent.reset();
}

function populateSpouseForm(context) {
    formPanels.spouse.reset();

    const heading = formPanels.spouse.querySelector('h3');
    const copy = formPanels.spouse.querySelector('.form-copy');
    const submitButton = formPanels.spouse.querySelector('button[type="submit"]');
    const spouse = context.person?.spouse || null;

    heading.textContent = spouse ? 'Edit spouse' : 'Add spouse';
    copy.textContent = spouse
        ? 'Update the spouse linked to this person.'
        : 'Create a spouse record linked to this person.';
    submitButton.textContent = spouse ? 'Update spouse' : 'Add spouse';

    if (spouse) {
        setFormValue(formPanels.spouse, 'full_name', spouse.name);
        setFormValue(formPanels.spouse, 'gender', spouse.gender);
        setFormValue(formPanels.spouse, 'birth_year', spouse.year);
        setFormValue(formPanels.spouse, 'notes', spouse.notes);
        return;
    }

    setFormValue(formPanels.spouse, 'gender', context.person?.gender === 'Female' ? 'Male' : 'Female');
}

function populateChildForm() {
    formPanels.child.reset();
}

function populateDeleteForm(context) {
    const submitButton = formPanels.delete.querySelector('button[type="submit"]');

    if (context.type === 'spouse') {
        deleteFormCopy.textContent = 'Remove the selected spouse node from the sample tree.';
        submitButton.disabled = false;
        submitButton.textContent = 'Delete spouse';
        return;
    }

    if (!context.parent) {
        deleteFormCopy.textContent = 'The sample root stays locked so the tree always has a center node.';
        submitButton.disabled = true;
        submitButton.textContent = 'Root cannot be deleted';
        return;
    }

    deleteFormCopy.textContent = 'Delete this person and the full branch below them from the sample tree.';
    submitButton.disabled = false;
    submitButton.textContent = 'Delete branch';
}

function openNodeModal(nodeRecord, preferredPanel = 'edit') {
    activeNodeRecord = nodeRecord;

    const context = getActiveContext(nodeRecord);
    if (!context) {
        return;
    }

    nodeModalTitle.textContent = context.entity.name;
    nodeModalMeta.textContent = getNodeMetaText({
        roleLabel: nodeRecord.roleLabel,
        gender: context.entity.gender,
        year: context.entity.year,
    });

    syncActionAvailability(nodeRecord);
    populateEditForm(context);
    populateParentForm();
    populateSpouseForm(context);
    populateChildForm();
    populateDeleteForm(context);

    const availablePreferredPanel = modalActionButtons.some((button) => !button.hidden && button.dataset.formTarget === preferredPanel)
        ? preferredPanel
        : 'edit';

    setActiveForm(availablePreferredPanel);
    nodeModal.hidden = false;
    document.body.style.overflow = 'hidden';
}

function closeNodeModal() {
    activeNodeRecord = null;
    nodeModal.hidden = true;
    hideModalMessage();
    document.body.style.overflow = '';
}

function attachNodeInteraction(group, nodeRecord, preferredPanel = 'edit') {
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
        class: `tree-node-circle ${node.spouse.gender === 'Female' ? 'female' : 'male'}`,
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
        type: 'spouse',
        spouseId: node.spouse.id,
        personId: node.id,
        name: node.spouse.name,
        gender: node.spouse.gender,
        year: node.spouse.year,
        roleLabel: 'Spouse node',
    }, 'edit');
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
            type: 'person',
            personId: node.id,
            name: node.name,
            gender: node.gender,
            year: node.year,
            roleLabel: node.depth === 0 ? 'Root person' : `Generation ${node.depth + 1}`,
        }, 'edit');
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
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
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
    setStatus(`Scale ${viewportState.scale.toFixed(2)}x. Drag to pan, scroll to zoom.`);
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

function renderTree(options = {}) {
    if (!svg || !canvas || !state.tree) {
        return;
    }

    const shouldFit = options.fit ?? true;

    annotateTree(state.tree);
    const maxDepth = getTreeDepth(state.tree);
    const spacing = 170;
    assignPositions(state.tree, -Math.PI / 2, (Math.PI * 3) / 2, spacing);
    const nodes = collectNodes(state.tree);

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
    if (shouldFit) {
        fitLayout(bounds);
    } else {
        updateTransform();
    }

    setStatus(`${nodes.length} people across ${maxDepth + 1} generations.`);
}

function applyEdit(formData) {
    const context = getActiveContext();
    if (!context) {
        throw new Error('The selected node is no longer available.');
    }

    const fullName = getFormValue(formData, 'full_name');
    if (!fullName) {
        throw new Error('Full name is required.');
    }

    context.entity.name = fullName;
    context.entity.gender = normalizeGender(getFormValue(formData, 'gender') || context.entity.gender);
    context.entity.year = getFormValue(formData, 'birth_year');
    context.entity.notes = getFormValue(formData, 'notes');

    return `${context.type === 'spouse' ? 'Spouse' : 'Person'} updated.`;
}

function applyParentAdd(formData) {
    const context = getActiveContext();
    if (!context || context.type !== 'person') {
        throw new Error('Choose a person node to add an upper level.');
    }

    const fullName = getFormValue(formData, 'full_name');
    if (!fullName) {
        throw new Error('Parent full name is required.');
    }

    const relationship = getFormValue(formData, 'relationship');
    const newParent = createPerson({
        full_name: fullName,
        gender: relationship === 'mother' ? 'Female' : 'Male',
        birth_year: getFormValue(formData, 'birth_year'),
        notes: getFormValue(formData, 'notes'),
    });
    newParent.children = [context.person];

    if (context.parent) {
        const index = context.parent.children.findIndex((child) => child.id === context.person.id);
        context.parent.children.splice(index, 1, newParent);
    } else {
        state.tree = newParent;
    }

    return `Added upper level above ${context.person.name}.`;
}

function applySpouseSave(formData) {
    const context = getActiveContext();
    if (!context || context.type !== 'person') {
        throw new Error('Choose a person node to add or edit a spouse.');
    }

    const fullName = getFormValue(formData, 'full_name');
    if (!fullName) {
        throw new Error('Spouse full name is required.');
    }

    if (!context.person.spouse) {
        context.person.spouse = createSpouse({
            full_name: fullName,
            gender: getFormValue(formData, 'gender'),
            birth_year: getFormValue(formData, 'birth_year'),
            notes: getFormValue(formData, 'notes'),
        }, context.person.gender);
        return `Added spouse for ${context.person.name}.`;
    }

    context.person.spouse.name = fullName;
    context.person.spouse.gender = normalizeGender(getFormValue(formData, 'gender') || context.person.spouse.gender);
    context.person.spouse.year = getFormValue(formData, 'birth_year');
    context.person.spouse.notes = getFormValue(formData, 'notes');
    return `Updated spouse for ${context.person.name}.`;
}

function applyChildAdd(formData) {
    const context = getActiveContext();
    if (!context || context.type !== 'person') {
        throw new Error('Choose a person node to add a child.');
    }

    const fullName = getFormValue(formData, 'full_name');
    if (!fullName) {
        throw new Error('Child full name is required.');
    }

    context.person.children.push(createPerson({
        full_name: fullName,
        gender: getFormValue(formData, 'gender'),
        birth_year: getFormValue(formData, 'birth_year'),
        notes: getFormValue(formData, 'notes'),
    }));

    return `Added child under ${context.person.name}.`;
}

function applyDelete() {
    const context = getActiveContext();
    if (!context) {
        throw new Error('The selected node is no longer available.');
    }

    if (context.type === 'spouse') {
        const deletedName = context.entity.name;
        context.owner.spouse = null;
        return `Deleted spouse ${deletedName}.`;
    }

    if (!context.parent) {
        throw new Error('The root person cannot be deleted in this sample.');
    }

    const deletedName = context.person.name;
    context.parent.children = context.parent.children.filter((child) => child.id !== context.person.id);
    return `Deleted ${deletedName} and that branch.`;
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
        setStatus('View reset.');
        return;
    }

    if (action === 'fit') {
        renderTree({ fit: true });
        return;
    }

    if (action === 'fullscreen') {
        toggleFullscreen();
    }
}

async function toggleFullscreen() {
    if (!document.fullscreenEnabled) {
        setStatus('Fullscreen is not available in this browser.');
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
    renderTree({ fit: true });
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
    setStatus(`Scale ${viewportState.scale.toFixed(2)}x. Drag to pan, scroll to zoom.`);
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

    try {
        let message = '';

        if (form.dataset.formPanel === 'edit') {
            message = applyEdit(formData);
        }

        if (form.dataset.formPanel === 'parent') {
            message = applyParentAdd(formData);
        }

        if (form.dataset.formPanel === 'spouse') {
            message = applySpouseSave(formData);
        }

        if (form.dataset.formPanel === 'child') {
            message = applyChildAdd(formData);
        }

        if (form.dataset.formPanel === 'delete') {
            message = applyDelete();
        }

        closeNodeModal();
        renderTree({ fit: true });
        setStatus(message);
    } catch (error) {
        showModalMessage(error instanceof Error ? error.message : 'Unable to complete that action.', 'error');
    }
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

initializeTreeState();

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
window.addEventListener('resize', () => renderTree({ fit: true }));

renderTree({ fit: true });
syncFullscreenState();