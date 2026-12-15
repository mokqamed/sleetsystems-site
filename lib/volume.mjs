// A range is what the merchant selected. It is never an exact dollar estimate.
const labels = new Map([
  ['under20', 'Under $20,000'],
  ['20to30', '$20,000 – $29,999'],
  ['30to40', '$30,000 – $39,999'],
  ['40plus', '$40,000 or more'],
]);

export function rangeLabel(value) {
  return labels.get(value) ?? null;
}
