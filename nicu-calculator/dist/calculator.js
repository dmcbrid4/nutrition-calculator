// Pure calculation functions. No display rounding is used in calculations.
export function numericValue(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function validateWeight(value) {
  const weight = numericValue(value);
  return weight !== null && weight > 0 ? null : 'Enter a dosing weight greater than 0 kg.';
}

export function validateFluid(fluid) {
  const errors = {};
  for (const field of ['rate', 'dextrose', 'sodium']) {
    const number = numericValue(fluid[field]);
    if (number === null || number < 0) errors[field] = 'Enter 0 or a positive number.';
  }
  if (numericValue(fluid.dextrose) > 100) errors.dextrose = 'Dextrose cannot exceed 100%.';
  if (!['tpn', 'fluid'].includes(fluid.type)) errors.type = 'Choose a fluid type.';
  if (!['prescribed', 'concentration'].includes(fluid.sodiumMethod)) errors.sodiumMethod = 'Choose a sodium method.';
  if (fluid.sodiumMethod === 'prescribed') {
    if (fluid.type !== 'tpn') errors.sodiumMethod = 'Prescribed sodium requires a TPN row.';
    const volume = numericValue(fluid.orderedVolume);
    if (volume === null || volume <= 0) errors.orderedVolume = 'Enter an ordered volume greater than 0.';
  }
  return errors;
}

export function calculateFluid(weightInput, fluid) {
  const errors = validateFluid(fluid);
  const weightError = validateWeight(weightInput);
  if (weightError || Object.keys(errors).length) return { values: null, errors, weightError };
  const weight = Number(weightInput);
  const rate = Number(fluid.rate);
  const volume = rate / weight * 24;
  const gir = Number(fluid.dextrose) * (rate / weight) / 6;
  const sodium = fluid.sodiumMethod === 'prescribed'
    ? Number(fluid.sodium) * (volume / Number(fluid.orderedVolume))
    : Number(fluid.sodium) * (volume / 100);
  const values = { volume, gir, sodium };
  if (!Object.values(values).every(Number.isFinite)) {
    return { values: null, errors: { calculation: 'These values exceed the calculation range. Check the inputs.' }, weightError: null };
  }
  return { values, errors, weightError: null };
}

export function calculateTotals(weight, fluids) {
  if (validateWeight(weight) || !fluids.length) return null;
  const totals = { volume: 0, gir: 0, sodium: 0 };
  for (const fluid of fluids) {
    const result = calculateFluid(weight, fluid);
    // Never silently exclude an incomplete or invalid fluid from a total.
    if (!result.values) return null;
    for (const key of Object.keys(totals)) totals[key] += result.values[key];
  }
  return Object.values(totals).every(Number.isFinite) ? totals : null;
}

export function formatValue(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value > 0 && value < 0.005) return '<0.01';
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
