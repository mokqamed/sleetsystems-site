// Sample products. Both prices are in cents.
export const products = [
  { name: 'Granola', pack: '12 oz', cash: 499, card: 514, code: '012345678905', ebtEligible:true },
  { name: 'Sparkling Water', pack: '12 fl oz', cash: 199, card: 205, code: '012345678912', ebtEligible:true },
  { name: 'Ground Coffee', pack: '10 oz', cash: 1099, card: 1132, code: '012345678929', ebtEligible:true }
];
// The checkout has one more SKU than the three printed shelf-label examples.
export const toy = {name:'Toy Car',pack:'1 pc',cash:599,card:617,code:'012345678936',ebtEligible:false};
export const checkoutItems = [...products,toy];

// Demo only. The two integer prices belong to the same printed shelf label.
export const money = cents => '$' + (cents / 100).toFixed(2);

export function adjust(cart, code, delta) {
  return cart.map(line => line.item.code === code
    ? {...line, qty: line.qty + delta}
    : line
  ).filter(line => line.qty > 0);
}

export function scan(cart, code, catalog) {
  const item = catalog.find(p => p.code === code);
  if (!item) return cart;
  return cart.some(line => line.item.code === code)
    ? adjust(cart, code, 1)
    : [...cart, {item, qty: 1}];
}

export function totals(cart) {
  return cart.reduce((sum, {item, qty}) => ({
    count: sum.count + qty,
    cash: sum.cash + item.cash * qty,
    card: sum.card + item.card * qty
  }), {count: 0, cash: 0, card: 0});
}

// Coordinates are texture pixels in the original 1920 × 1080 TestStore capture.
export function cashierAction(x, y, cart, catalog) {
  if (x >= 1818 && x < 1886 && y >= 59 && y < 131) return [];
  if (x >= 39 && x < 699 && y >= 435 && y < 1080) {
    const index = Math.floor((y-435)/220)*3 + Math.floor((x-39)/220);
    if (catalog[index] && (x-39)%220 < 206 && (y-435)%220 < 206) return scan(cart, catalog[index].code, catalog);
  }
  const line = cart[Math.floor((y - 149) / 109)];
  if (!line) return;
  if (x >= 1154 && x < 1212) return adjust(cart, line.item.code, -line.qty);
  if ((y - 149) % 109 > 81) return;
  if (x >= 1707 && x < 1782) return adjust(cart, line.item.code, -1);
  if (x >= 1815 && x < 1888) return adjust(cart, line.item.code, 1);
}
