import { calculateFluid, calculateTotals, formatValue, validateWeight } from './calculator.js';

const $ = (selector, root = document) => root.querySelector(selector);
let nextId = 1;
const newFluid = (type = 'fluid') => ({ id: nextId++, name: type === 'tpn' ? 'TPN' : 'Continuous fluid', type, rate: '', dextrose: '', sodiumMethod: type === 'tpn' ? 'prescribed' : 'concentration', sodium: '', orderedVolume: '' });
let state = { weight: '', fluids: [newFluid('tpn')], example: false };
let undoState = null;
let touched = new Set();

function remember(message) {
  undoState = structuredClone(state);
  $('#undo-message').textContent = message;
  $('#undo-notice').hidden = false;
}
function hideUndo() { undoState = null; $('#undo-notice').hidden = true; }

function configureRow(card, fluid) {
  const prescribed = fluid.sodiumMethod === 'prescribed';
  $('[data-field="sodiumMethod"] option[value="prescribed"]', card).disabled = fluid.type !== 'tpn';
  $('.ordered-field', card).hidden = fluid.type !== 'tpn' || !prescribed;
  $('.fluid-inputs', card).classList.toggle('no-ordered', fluid.type !== 'tpn' || !prescribed);
  $('[data-sodium-unit]', card).textContent = prescribed ? 'mEq/kg/day' : 'mEq/100 mL';
  $('[data-method-hint]', card).textContent = prescribed ? 'Prescribed in TPN order' : 'Concentration in infused fluid';
  $('[data-field="sodium"]', card).setAttribute('aria-label', `Sodium (${prescribed ? 'mEq/kg/day prescribed in TPN' : 'mEq/100 mL of infused fluid'})`);
}

function createRow(fluid, index) {
  const card = $('#fluid-template').content.firstElementChild.cloneNode(true);
  card.dataset.id = fluid.id;
  card.setAttribute('aria-label', `Fluid ${index + 1}`);
  $('.fluid-number', card).textContent = String(index + 1).padStart(2, '0');
  for (const element of card.querySelectorAll('[data-field]')) {
    const field = element.dataset.field;
    const id = `fluid-${fluid.id}-${field}`;
    element.id = id;
    element.value = fluid[field];
    const label = $(`[data-label="${field}"]`, card);
    if (label) label.htmlFor = id;
    const error = $(`[data-error="${field}"]`, card);
    if (error) { error.id = `${id}-error`; element.setAttribute('aria-describedby', error.id); }
  }
  $('[data-name-label]', card).htmlFor = `fluid-${fluid.id}-name`;
  $('[data-type-label]', card).htmlFor = `fluid-${fluid.id}-type`;
  $('[data-action="remove"]', card).setAttribute('aria-label', `Remove fluid ${index + 1}`);
  configureRow(card, fluid);
  return card;
}

function renderRows() {
  $('#fluid-list').replaceChildren(...state.fluids.map(createRow));
  if (!state.fluids.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No fluids added. Add a fluid to start calculating.';
    $('#fluid-list').append(empty);
  }
  $('#fluid-count').textContent = state.fluids.length;
  $('#weight').value = state.weight;
  $('#example-label').hidden = !state.example;
  updateResults();
}

function showError(input, element, error, visible) {
  input.setAttribute('aria-invalid', error && visible ? 'true' : 'false');
  element.textContent = visible ? error || '' : '';
}

function updateResults() {
  const weightError = validateWeight(state.weight);
  showError($('#weight'), $('#weight-error'), weightError, touched.has('weight'));
  let incomplete = 0;
  for (const fluid of state.fluids) {
    const card = $(`[data-id="${fluid.id}"]`);
    const result = calculateFluid(state.weight, fluid);
    if (!result.values) incomplete++;
    for (const field of ['rate', 'dextrose', 'sodium', 'orderedVolume']) {
      showError($(`[data-field="${field}"]`, card), $(`[data-error="${field}"]`, card), result.errors[field], touched.has(`${fluid.id}-${field}`));
    }
    for (const key of ['volume', 'gir', 'sodium']) $(`[data-result="${key}"]`, card).textContent = formatValue(result.values?.[key]);
    const rowError = $('[data-row-error]', card);
    rowError.textContent = result.errors.calculation || '';
    rowError.hidden = !result.errors.calculation;
  }
  const totals = calculateTotals(state.weight, state.fluids);
  for (const key of ['volume', 'gir', 'sodium']) $('#total-' + key).textContent = formatValue(totals?.[key]);
  const status = $('#calculation-status');
  status.classList.toggle('is-ready', !!totals);
  let message;
  if (weightError) message = 'Enter a valid dosing weight and complete the fluid inputs to see totals.';
  else if (!state.fluids.length) message = 'Add a fluid to calculate delivery.';
  else if (incomplete) message = `Complete or correct ${incomplete} fluid ${incomplete === 1 ? 'row' : 'rows'} to see totals. All fluids must be included.`;
  else if (!totals) message = 'The total exceeds the calculation range. Check the inputs.';
  else message = `${state.fluids.length} ${state.fluids.length === 1 ? 'fluid' : 'fluids'} included · totals reflect current rates over 24 hours.`;
  if (status.textContent !== message) status.textContent = message;
}

$('#weight').addEventListener('input', event => { hideUndo(); state.weight = event.target.value; updateResults(); });
$('#weight').addEventListener('blur', () => { touched.add('weight'); updateResults(); });

$('#fluid-list').addEventListener('input', event => {
  const field = event.target.dataset.field;
  if (!field || event.target.tagName === 'SELECT') return;
  hideUndo();
  const card = event.target.closest('.fluid-card');
  const fluid = state.fluids.find(item => item.id === Number(card.dataset.id));
  fluid[field] = event.target.value;
  updateResults();
});

$('#fluid-list').addEventListener('change', event => {
  if (event.target.tagName !== 'SELECT') return;
  hideUndo();
  const card = event.target.closest('.fluid-card');
  const fluid = state.fluids.find(item => item.id === Number(card.dataset.id));
  const field = event.target.dataset.field;
  fluid[field] = event.target.value;
  // Never reinterpret an existing sodium value using different units.
  if (field === 'type' || field === 'sodiumMethod') {
    fluid.sodium = '';
    $('[data-field="sodium"]', card).value = '';
    touched.delete(`${fluid.id}-sodium`);
  }
  if (field === 'type') {
    fluid.sodiumMethod = fluid.type === 'tpn' ? 'prescribed' : 'concentration';
    $('[data-field="sodiumMethod"]', card).value = fluid.sodiumMethod;
    if (fluid.name === 'TPN' || fluid.name === 'Continuous fluid') {
      fluid.name = fluid.type === 'tpn' ? 'TPN' : 'Continuous fluid';
      $('[data-field="name"]', card).value = fluid.name;
    }
  }
  configureRow(card, fluid);
  updateResults();
});

$('#fluid-list').addEventListener('focusout', event => {
  const field = event.target.dataset.field;
  const card = event.target.closest('.fluid-card');
  if (!field || !card) return;
  touched.add(`${card.dataset.id}-${field}`);
  updateResults();
});

$('#fluid-list').addEventListener('click', event => {
  const button = event.target.closest('[data-action="remove"]');
  if (!button) return;
  remember('Fluid removed.');
  const id = Number(button.closest('.fluid-card').dataset.id);
  state.fluids = state.fluids.filter(fluid => fluid.id !== id);
  renderRows();
  $('#add-fluid').focus();
});

$('#add-fluid').addEventListener('click', () => {
  hideUndo();
  const fluid = newFluid();
  state.fluids.push(fluid);
  renderRows();
  $(`#fluid-${fluid.id}-name`).focus();
  $(`#fluid-${fluid.id}-name`).select();
});
$('#clear-all').addEventListener('click', () => {
  remember('Calculator cleared.');
  state = { weight: '', fluids: [newFluid('tpn')], example: false };
  touched.clear(); renderRows(); $('#weight').focus();
});
$('#load-example').addEventListener('click', () => {
  remember('Fictional example loaded. Previous entries can be restored.');
  state = { weight: '1.2', example: true, fluids: [
    { ...newFluid('tpn'), name: 'TPN · example', rate: '6', dextrose: '12.5', sodium: '3', orderedVolume: '120' },
    { ...newFluid(), name: 'Dextrose / sodium fluid · example', rate: '0.5', dextrose: '5', sodium: '2' }
  ] };
  touched.clear(); renderRows();
});
$('#undo-button').addEventListener('click', () => { if (!undoState) return; state = undoState; hideUndo(); touched.clear(); renderRows(); });
$('#dismiss-undo').addEventListener('click', hideUndo);
$('.method-link').addEventListener('click', () => { $('#calculation-method').open = true; });

window.addEventListener('pageshow', event => {
  if (event.persisted) {
    state = { weight: '', fluids: [newFluid('tpn')], example: false };
    touched.clear(); hideUndo(); renderRows();
  }
});
renderRows();
