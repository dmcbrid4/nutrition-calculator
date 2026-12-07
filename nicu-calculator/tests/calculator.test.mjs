import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFluid, calculateTotals, formatValue, validateWeight } from '../dist/calculator.js';

const tpn = { type: 'tpn', rate: '6', dextrose: '12.5', sodiumMethod: 'prescribed', sodium: '3', orderedVolume: '120' };
const fluid = { type: 'fluid', rate: '0.5', dextrose: '5', sodiumMethod: 'concentration', sodium: '2', orderedVolume: '' };
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

test('GIR matches the independent UCSF volume-based equation', () => {
  // 80 mL/kg/day of D10: GIR = 10 * 80 / 144.
  const result = calculateFluid(3, { ...fluid, rate: 10, dextrose: 10 });
  close(result.values.volume, 80);
  close(result.values.gir, 50 / 9);
});
test('TPN delivers its prescribed sodium at its ordered volume', () => {
  const { values } = calculateFluid('1.2', tpn);
  close(values.volume, 120);
  close(values.gir, 125 / 12);
  close(values.sodium, 3);
});
test('changing only TPN rate proportionally changes delivery, preserving the order', () => {
  const order = { ...tpn };
  const baseline = calculateFluid(1.2, order).values;
  for (const factor of [0, 0.5, 1.5, 2]) {
    const changed = calculateFluid(1.2, { ...order, rate: 6 * factor }).values;
    for (const key of ['volume', 'gir', 'sodium']) close(changed[key], baseline[key] * factor);
  }
  assert.deepEqual(order, tpn);
});
test('concentration sodium follows infused mL and is independent of ordered volume', () => {
  // 0.5 mL/hr * 24 = 12 mL; 2 mEq/100 mL = 0.24 mEq; /1.2 kg = 0.2.
  const { values } = calculateFluid(1.2, fluid);
  close(values.volume, 10);
  close(values.sodium, 0.2);
  assert.deepEqual(calculateFluid(1.2, { ...fluid, orderedVolume: 999 }).values, values);
  assert.deepEqual(calculateFluid(1.2, { ...fluid, type: 'tpn' }).values, values);
});
test('multiple-fluid totals sum full precision and respond to a rate change', () => {
  const totals = calculateTotals(1.2, [tpn, fluid]);
  close(totals.volume, 130);
  close(totals.gir, 775 / 72);
  close(totals.sodium, 3.2);
  const changed = calculateTotals(1.2, [{ ...tpn, rate: 3 }, fluid]);
  close(changed.volume, 70);
  close(changed.gir, 50 / 9);
  close(changed.sodium, 1.7);
});
test('zeros are valid; blank glucose or sodium is never treated as zero', () => {
  assert.deepEqual(calculateFluid(1, { ...fluid, rate: 0, dextrose: 0, sodium: 0 }).values, { volume: 0, gir: 0, sodium: 0 });
  for (const key of ['rate', 'dextrose', 'sodium']) {
    assert.equal(calculateFluid(1, { ...fluid, [key]: '' }).values, null);
    assert.equal(calculateTotals(1, [tpn, { ...fluid, [key]: '' }]), null);
  }
});
test('invalid weights and numeric inputs withhold results', () => {
  for (const weight of ['', ' ', 0, -1, Infinity, NaN, null, undefined, 'abc']) {
    assert.ok(validateWeight(weight));
    assert.equal(calculateTotals(weight, [fluid]), null);
  }
  for (const key of ['rate', 'dextrose', 'sodium', 'orderedVolume']) {
    for (const value of [-1, Infinity, 'NaN', '', null]) assert.equal(calculateFluid(1, { ...tpn, [key]: value }).values, null);
  }
  assert.equal(calculateFluid(1, { ...tpn, orderedVolume: 0 }).values, null);
  assert.equal(calculateFluid(1, { ...tpn, dextrose: 101 }).values, null);
  assert.equal(calculateFluid(1, { ...tpn, type: 'fluid' }).values, null);
  assert.equal(calculateFluid(1, { ...tpn, sodiumMethod: 'unknown' }).values, null);
});
test('overflow and empty lists never produce a misleading total', () => {
  assert.equal(calculateFluid(1e-320, tpn).values, null);
  assert.equal(calculateTotals(1, []), null);
  assert.equal(calculateTotals(1, [{ ...fluid, rate: 1e308 }]), null);
});
test('display rounding does not hide a very small positive value as zero', () => {
  assert.equal(formatValue(0), '0.00');
  assert.equal(formatValue(0.001), '<0.01');
  assert.equal(formatValue(10.763888888889), '10.76');
  assert.equal(formatValue(null), '—');
  assert.equal(formatValue(Infinity), '—');
});
