const svgNamespace = 'http://www.w3.org/2000/svg';

const config = window.circleTreeConfig;
const svg = document.getElementById('circle-tree');
const canvas = document.getElementById('tree-canvas');
const statusElement = document.getElementById('tree-status');
const toolbarButtons = Array.from(document.querySelectorAll('[data-action]'));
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
    isAdmin: Boolean(config.currentUser?.is_admin),
};

let activeNodeRecord = null;

function createSvgElement(tagName, attributes = {}) {
    const element = document.createElementNS(svgNamespace, tagName);

    Object.entries(attributes).forEach(([key, value]) => {
        element.setAttribute(key, String(value));
    });

    return element;
}

async function apiRequest(action, options = {}) {
    const method = options.method || 'GET';
    const url = new URL(config.apiUrl, window.location.href);
    url.searchParams.set('action', action);

    const fetchOptions = {
        method,
        headers: {},
    };

    if (method === 'POST') {
        fetchOptions.headers['X-CSRF-Token'] = config.csrfToken;
        fetchOptions.body = options.body;
    }

    const response = await fetch(url, fetchOptions);
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
        throw new Error(payload.message || 'Request failed.');
    }

    return payload;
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

function mapApiPerson(person) {
    return {
        id: Number(person.id),
        name: person.full_name,
        gender: person.gender || '',
        birthDate: person.birth_date || '',
        placeOfBirth: person.place_of_birth || '',
        notes: person.notes || '',
        canEdit: Boolean(person.can_edit),
        spouse: person.spouse
            ? {
                id: Number(person.spouse.id),
                ownerPersonId: Number(person.id),
                name: person.spouse.full_name,
                gender: person.spouse.gender || '',
                birthDate: person.spouse.birth_date || '',
                placeOfBirth: person.spouse.place_of_birth || '',
                notes: person.spouse.notes || '',
                canEdit: Boolean(person.can_edit),
            }
            : null,
        children: Array.isArray(person.children) ? person.children.map(mapApiPerson) : [],
    };
}

function buildRenderableTree(roots) {
    if (!Array.isArray(roots) || roots.length === 0) {
        return null;
    }

    const mappedRoots = roots.map(mapApiPerson);
    if (mappedRoots.length === 1) {
        return mappedRoots[0];
    }

    return {
        id: 0,
        name: 'All Families',
        gender: '',
        birthDate: '',
        placeOfBirth: '',
        notes: '',
        canEdit: false,
        isVirtual: true,
        spouse: null,
        children: mappedRoots,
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

function makePersonPayload(formData) {
    const payload = new FormData();
    payload.append('full_name', getFormValue(formData, 'full_name'));
    payload.append('gender', getFormValue(formData, 'gender'));
    payload.append('birth_date', getFormValue(formData, 'birth_date'));
    payload.append('place_of_birth', getFormValue(formData, 'place_of_birth'));
    payload.append('notes', getFormValue(formData, 'notes'));
    return payload;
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
    const parts = [nodeRecord.roleLabel, nodeRecord.gender, nodeRecord.birthDate].filter(Boolean);
    return parts.join(' • ') || 'Family member';
}

function syncActionAvailability(nodeRecord) {
    const actions = {
        edit: Boolean(nodeRecord.canEdit),
        parent: nodeRecord.type === 'person' && nodeRecord.canEdit,
        spouse: nodeRecord.type === 'person' && nodeRecord.canEdit,
        child: nodeRecord.type === 'person' && nodeRecord.canEdit,
        delete: nodeRecord.canEdit,
    };

    modalActionButtons.forEach((button) => {
        button.hidden = !actions[button.dataset.formTarget];
    });
}

function populateEditForm(nodeRecord) {
    const heading = formPanels.edit.querySelector('h3');
    const copy = formPanels.edit.querySelector('.form-copy');
    const submitButton = formPanels.edit.querySelector('button[type="submit"]');
    const isSpouse = nodeRecord.type === 'spouse';

    heading.textContent = isSpouse ? 'Edit spouse' : 'Edit family member';
    copy.textContent = isSpouse
        ? 'Update the selected spouse and save it to the live tree.'
        : 'Update the selected person and save it to the live tree.';
    submitButton.textContent = isSpouse ? 'Save spouse changes' : 'Save changes';

    setFormValue(formPanels.edit, 'full_name', nodeRecord.name);
    setFormValue(formPanels.edit, 'gender', nodeRecord.gender);
    setFormValue(formPanels.edit, 'birth_date', nodeRecord.birthDate);
    setFormValue(formPanels.edit, 'place_of_birth', nodeRecord.placeOfBirth);
    setFormValue(formPanels.edit, 'notes', nodeRecord.notes);
}

function populateParentForm(nodeRecord) {
    formPanels.parent.reset();
    setFormValue(formPanels.parent, 'gender', nodeRecord.gender === 'Female' ? 'Male' : 'Female');
}

function populateSpouseForm(nodeRecord) {
    formPanels.spouse.reset();

    const heading = formPanels.spouse.querySelector('h3');
    const copy = formPanels.spouse.querySelector('.form-copy');
    const submitButton = formPanels.spouse.querySelector('button[type="submit"]');
    const spouse = nodeRecord.spouse || null;

    heading.textContent = spouse ? 'Edit spouse' : 'Add spouse';
    copy.textContent = spouse
        ? 'Update the spouse linked to this person.'
        : 'Create a spouse record linked to this person.';
    submitButton.textContent = spouse ? 'Update spouse' : 'Add spouse';

    if (spouse) {
        setFormValue(formPanels.spouse, 'full_name', spouse.name);
        setFormValue(formPanels.spouse, 'gender', spouse.gender);
        setFormValue(formPanels.spouse, 'birth_date', spouse.birthDate);
        setFormValue(formPanels.spouse, 'place_of_birth', spouse.placeOfBirth);
        setFormValue(formPanels.spouse, 'notes', spouse.notes);
        return;
    }

    setFormValue(formPanels.spouse, 'gender', nodeRecord.gender === 'Female' ? 'Male' : 'Female');
}

function populateChildForm() {
    formPanels.child.reset();
}

function populateDeleteForm(nodeRecord) {
    const submitButton = formPanels.delete.querySelector('button[type="submit"]');

    if (nodeRecord.type === 'spouse') {
        deleteFormCopy.textContent = 'Delete the selected spouse record from the live tree.';
        submitButton.disabled = false;
        submitButton.textContent = 'Delete spouse';
        return;
    }

    deleteFormCopy.textContent = 'Delete this person and every descendant below this branch from the live tree.';
    submitButton.disabled = false;
    submitButton.textContent = 'Delete branch';
}

function openNodeModal(nodeRecord, preferredPanel = 'edit') {
    activeNodeRecord = nodeRecord;
    nodeModalTitle.textContent = nodeRecord.name;
    nodeModalMeta.textContent = getNodeMetaText(nodeRecord);

    syncActionAvailability(nodeRecord);
    populateEditForm(nodeRecord);
    if (nodeRecord.type === 'person') {
        populateParentForm(nodeRecord);
        populateSpouseForm(nodeRecord);
        populateChildForm();
    }
    populateDeleteForm(nodeRecord);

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
    if (!nodeRecord.canEdit || nodeRecord.isVirtual) {
        group.classList.add('readonly');
        return;
    }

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
    if (node.isVirtual) {
        return `${node.children.length} root branches`;
    }

    const details = [node.gender, node.birthDate, node.placeOfBirth].filter(Boolean).join(' • ');
    return details || 'No profile details yet';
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
    subtitle.textContent = ['Spouse', node.spouse.birthDate].filter(Boolean).join(' • ');

    group.append(circle, label, subtitle);
    attachNodeInteraction(group, {
        type: 'spouse',
        spouseId: node.spouse.id,
        personId: node.spouse.ownerPersonId,
        name: node.spouse.name,
        gender: node.spouse.gender,
        birthDate: node.spouse.birthDate,
        placeOfBirth: node.spouse.placeOfBirth,
        notes: node.spouse.notes,
        canEdit: node.spouse.canEdit,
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

        const circleClass = node.isVirtual
            ? 'tree-node-circle root'
            : node.depth === 0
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
            birthDate: node.birthDate,
            placeOfBirth: node.placeOfBirth,
            notes: node.notes,
            canEdit: node.canEdit,
            spouse: node.spouse,
            isVirtual: Boolean(node.isVirtual),
            roleLabel: node.isVirtual ? 'All editable roots' : node.depth === 0 ? 'Root person' : `Generation ${node.depth + 1}`,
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

function renderEmptyState() {
    svg.replaceChildren();
    setStatus(state.isAdmin ? 'No family members found yet. Create the first root in the dashboard.' : 'No family members available yet.');
}

function renderTree(options = {}) {
    if (!svg || !canvas) {
        return;
    }

    if (!state.tree) {
        renderEmptyState();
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

    setStatus(`${nodes.filter((node) => !node.isVirtual).length} family member${nodes.length === 1 ? '' : 's'} loaded.`);
}

async function loadTree(options = {}) {
    setStatus('Loading tree...');
    const response = await apiRequest('tree');
    state.isAdmin = Boolean(response.data.is_admin);
    state.tree = buildRenderableTree(response.data.tree);
    renderTree({ fit: options.fit ?? true });
}

async function saveEdit(formData) {
    if (!activeNodeRecord) {
        return;
    }

    const payload = makePersonPayload(formData);
    if (activeNodeRecord.type === 'spouse') {
        payload.append('person_id', String(activeNodeRecord.personId));
        return apiRequest('update_spouse', { method: 'POST', body: payload });
    }

    payload.append('person_id', String(activeNodeRecord.personId));
    return apiRequest('update_person', { method: 'POST', body: payload });
}

async function saveParent(formData) {
    if (!activeNodeRecord || activeNodeRecord.type !== 'person') {
        throw new Error('Choose a person node to add an upper level.');
    }

    const payload = makePersonPayload(formData);
    payload.append('child_id', String(activeNodeRecord.personId));
    return apiRequest('create_parent', { method: 'POST', body: payload });
}

async function saveSpouse(formData) {
    if (!activeNodeRecord || activeNodeRecord.type !== 'person') {
        throw new Error('Choose a person node to add or edit a spouse.');
    }

    const payload = makePersonPayload(formData);
    payload.append('person_id', String(activeNodeRecord.personId));

    if (activeNodeRecord.spouse) {
        return apiRequest('update_spouse', { method: 'POST', body: payload });
    }

    return apiRequest('create_spouse', { method: 'POST', body: payload });
}

async function saveChild(formData) {
    if (!activeNodeRecord || activeNodeRecord.type !== 'person') {
        throw new Error('Choose a person node to add a child.');
    }

    const payload = makePersonPayload(formData);
    payload.append('parent_id', String(activeNodeRecord.personId));
    return apiRequest('create_person', { method: 'POST', body: payload });
}

async function deleteNode() {
    if (!activeNodeRecord) {
        return;
    }

    const payload = new FormData();
    if (activeNodeRecord.type === 'spouse') {
        payload.append('person_id', String(activeNodeRecord.personId));
        return apiRequest('delete_spouse', { method: 'POST', body: payload });
    }

    payload.append('person_id', String(activeNodeRecord.personId));
    return apiRequest('delete_person', { method: 'POST', body: payload });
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

async function handleModalFormSubmit(event) {
    event.preventDefault();
    if (!activeNodeRecord) {
        return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
        let response;

        if (form.dataset.formPanel === 'edit') {
            response = await saveEdit(formData);
        }

        if (form.dataset.formPanel === 'parent') {
            response = await saveParent(formData);
        }

        if (form.dataset.formPanel === 'spouse') {
            response = await saveSpouse(formData);
        }

        if (form.dataset.formPanel === 'child') {
            response = await saveChild(formData);
        }

        if (form.dataset.formPanel === 'delete') {
            response = await deleteNode();
        }

        closeNodeModal();
        await loadTree({ fit: true });
        setStatus(response?.message || 'Saved successfully.');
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

loadTree({ fit: true }).catch((error) => {
    setStatus(error instanceof Error ? error.message : 'Unable to load the family tree.');
});
syncFullscreenState();