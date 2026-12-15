// site/tools/checkout.js
var products = [
  { name: "Granola", pack: "12 oz", cash: 499, card: 514, code: "012345678905", ebtEligible: true },
  { name: "Sparkling Water", pack: "12 fl oz", cash: 199, card: 205, code: "012345678912", ebtEligible: true },
  { name: "Ground Coffee", pack: "10 oz", cash: 1099, card: 1132, code: "012345678929", ebtEligible: true }
];
var toy = { name: "Toy Car", pack: "1 pc", cash: 599, card: 617, code: "012345678936", ebtEligible: false };
var checkoutItems = [...products, toy];
var money = (cents) => "$" + (cents / 100).toFixed(2);
function adjust(cart, code, delta) {
  return cart.map(
    (line) => line.item.code === code ? { ...line, qty: line.qty + delta } : line
  ).filter((line) => line.qty > 0);
}
function scan(cart, code, catalog) {
  const item2 = catalog.find((p) => p.code === code);
  if (!item2) return cart;
  return cart.some((line) => line.item.code === code) ? adjust(cart, code, 1) : [...cart, { item: item2, qty: 1 }];
}
function totals(cart) {
  return cart.reduce((sum, { item: item2, qty }) => ({
    count: sum.count + qty,
    cash: sum.cash + item2.cash * qty,
    card: sum.card + item2.card * qty
  }), { count: 0, cash: 0, card: 0 });
}

// site/tools/teststore.js
var ink = "#0c2c40";
var label = "#37474f";
var blue = "#0077b5";
function text(g, str, x, y, size, color = label, align = "left", bold = false) {
  g.font = (bold ? "700 " : "400 ") + size + "px TestStore, sans-serif";
  g.fillStyle = color;
  g.textAlign = align;
  g.fillText(str, x, y);
}
function rect(g, color, x, y, w, h) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}
function tile(g, img, x, y, size, item2) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.roundRect(0, 0, size, size, item2 ? 14 : 10);
  g.clip();
  const bg = g.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, "#fff8ed");
  bg.addColorStop(1, "#dacfbf");
  rect(g, bg, 0, 0, size, size);
  g.shadowColor = "#48382855";
  g.shadowOffsetY = size * 0.045;
  g.shadowBlur = size * 0.065;
  if (img) {
    if (img.width === img.height) g.drawImage(img, 0, 0, size, size);
    else g.drawImage(img, size * 0.03, 0, size * 0.94, size);
  }
  if (item2) {
    g.shadowOffsetY = 1;
    g.shadowBlur = 4;
    g.shadowColor = "#000b";
    const shade = g.createLinearGradient(0, 0, 0, size);
    shade.addColorStop(0, "#30271c18");
    shade.addColorStop(0.45, "#30271c00");
    shade.addColorStop(1, "#211c19c0");
    rect(g, shade, 0, 0, size, size);
    text(g, money(item2.cash), size - 9, 29, 18, "white", "right", true);
    text(g, item2.name, 14, size - 19, 18, "white", "left", true);
  }
  g.restore();
}
function cashier(g, source, photos, cart, sum, layout) {
  g.drawImage(source, 0, 0, 1920, 1080);
  const sky = "#f0faff";
  rect(g, sky, 0, 0, 385, 42);
  rect(g, sky, 1495, 0, 425, 42);
  g.drawImage(source, 1505, 2, 115, 32, 1585, 2, 115, 32);
  text(g, "Label printer", 1702, 23, 16, ink);
  g.drawImage(source, 1708, 2, 23, 32, 1814, 2, 23, 32);
  text(g, "Your Store \xB7 TestStore", 28, 23, 16, ink);
  text(g, "Cashier", 1840, 23, 16, ink);
  rect(g, blue, 453, 139, 86, 41);
  text(g, layout.department || "Grocery", 496, 167, 18, "white", "center");
  if (layout.groups) {
    rect(g, sky, 550, 132, 151, 60);
    rect(g, sky, 0, 203, 703, 221);
    layout.groups.forEach((name, i) => {
      const x = 39 + i % 4 * 165, y = 216 + Math.floor(i / 4) * 104;
      g.beginPath();
      g.roundRect(x, y, 151, 91, 8);
      g.fillStyle = "#d6ecf8";
      g.fill();
      text(g, name, x + 75, y + 53, 18, ink, "center");
    });
  }
  rect(g, sky, 0, 427, 703, 653);
  Array.from(photos).forEach(([item2, img], i) => tile(g, img, 39 + 220 * (i % 3), 435 + 220 * Math.floor(i / 3), 206, item2));
  rect(g, "white", 1145, 138, 746, 710);
  cart.forEach(({ item: item2, qty }, i) => {
    const y = i * 109;
    g.drawImage(source, 1163, 159, 43, 88, 1163, 159 + y, 43, 88);
    const tagged = item2.ebtEligible === false;
    const mid = y + (tagged ? 192 : 203);
    for (const [x, color, plus] of [[1745, "#e53935", false], [1851, "#43a047", true]]) {
      g.fillStyle = "#e9edf0";
      g.beginPath();
      g.roundRect(x - 26, mid - 26, 52, 52, 6);
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 1.7;
      g.beginPath();
      if (plus) {
        g.arc(x, mid, 7.2, 0, 2 * Math.PI);
        g.moveTo(x, mid - 4.5);
        g.lineTo(x, mid + 4.5);
      }
      g.moveTo(x - 5, mid);
      g.lineTo(x + 5, mid);
      g.stroke();
    }
    text(g, String(qty), 1798, mid + 7, 20, label, "center");
    if (tagged) text(g, "No EBT", 1798, y + 238, 16, "#536878", "center");
    tile(g, photos.get(item2.original || item2), 1213, 172 + y, 63);
    text(g, item2.options ? item2.name + " (" + item2.options + ")" : item2.name, 1288, 178 + y, 18);
    text(g, money(item2.cash * qty), 1288, 206 + y, 18, "#111");
    rect(g, "#e0e0e0", 1162, 257 + y, 712, 1);
  });
  rect(g, "#eee", 1145, 841, 746, 1);
  rect(g, "white", 1630, 847, 257, 112);
  text(g, "Sub: " + money(sum.cash), 1878, 869, 18, label, "right");
  text(g, "Tax: $0.00", 1878, 899, 18, label, "right");
  text(g, money(sum.cash), 1878, 946, 28, ink, "right", true);
  rect(g, "white", 1145, 962, 746, 103);
  const tender = layout.ebt === false ? [
    [1158, 265, "Cash " + money(sum.cash), "#43a047"],
    [1430, 265, "Card " + money(sum.card), "#0077b6"],
    [1702, 176, "Split", "#e9edf0", ink]
  ] : [
    [1158, 190, "Cash " + money(sum.cash), "#43a047"],
    [1355, 190, "Card " + money(sum.card), "#0077b6"],
    [1552, 190, "EBT", "#6d28d9"],
    [1749, 129, "Split", "#e9edf0", ink]
  ];
  for (const [x, w, caption, bg, fg = "white"] of tender) {
    g.beginPath();
    g.roundRect(x, 966, w, 93, 7);
    g.fillStyle = bg;
    g.fill();
    text(g, caption, x + w / 2, 1020, 18, fg, "center");
  }
}

// site/tools/business-catalog.js
var [granola, water] = products;
var item = (code, name, cash, card, photo) => ({ code, name, cash, card, photo });
var burger = item("burger", "Cheeseburger", 1095, 1128, 0);
var fries = item("fries", "French Fries", 395, 407, 1);
var lemonade = item("lemonade", "Lemonade", 325, 335, 2);
var chips = item("chips", "Potato Chips", 249, 256, 3);
var pretzels = item("pretzels", "Pretzels", 179, 184, 4);
var cola = item("cola", "Cola", 229, 236, 5);
var apple = item("apple", "Apple", 99, 102, 6);
var milk = item("milk", "Milk", 329, 339, 7);
var eggs = item("eggs", "Eggs", 349, 359, 8);
var latte = item("latte", "Latte", 450, 464, "latte");
var iced = item("iced", "Iced Latte", 500, 515, "iced-latte");
var croissant = item("croissant", "Butter Croissant", 350, 361, "croissant");
var muffin = item("muffin", "Chocolate Muffin", 375, 386, "muffin");
var catalogs = {
  all: { catalog: checkoutItems, order: products },
  cafe: {
    department: "Cafe",
    ebt: false,
    groups: ["Espresso", "Iced Drinks", "Tea", "Bakery", "Breakfast", "Lunch", "Snacks"],
    catalog: [croissant, muffin, iced, latte],
    order: [latte, croissant, iced]
  },
  grocery: {
    department: "Grocery",
    groups: ["Produce", "Dairy", "Bakery", "Drinks", "Breakfast", "Toys", "Pantry"],
    catalog: [apple, milk, eggs, granola, water, toy],
    order: [apple, eggs, granola]
  },
  restaurant: {
    department: "Menu",
    ebt: false,
    groups: ["Starters", "Burgers", "Sides", "Drinks", "Sandwiches", "Kids", "Desserts"],
    catalog: [burger, fries, lemonade, cola, water, muffin],
    order: [burger, fries, lemonade]
  },
  convenience: {
    department: "Snacks",
    groups: ["Snacks", "Drinks", "Grocery", "Coffee", "Candy", "Toys", "Household"],
    catalog: [chips, pretzels, cola, water, granola, toy],
    order: [chips, water, toy]
  }
};
function productPhotos(defaultPhotos) {
  const photos = new Map(defaultPhotos);
  const files = /* @__PURE__ */ new Map();
  function load(path) {
    if (!files.has(path)) {
      const image = new Image();
      image.src = path;
      files.set(path, image.decode().then(() => image).catch(() => {
        files.delete(path);
        return null;
      }));
    }
    return files.get(path);
  }
  return async function photo(item2) {
    if (photos.has(item2)) return photos.get(item2);
    const { photo: key } = item2;
    let image;
    if (typeof key === "number") {
      const sheet = await load("/assets/store/products.webp");
      if (!sheet) return;
      const size = sheet.width / 3;
      image = document.createElement("canvas");
      image.width = image.height = size;
      image.getContext("2d").drawImage(sheet, key % 3 * size + 2, Math.floor(key / 3) * size + 2, size - 4, size - 4, 0, 0, size, size);
    } else if (key) {
      image = await load("/assets/demo-" + key + ".webp");
    }
    if (image) photos.set(item2, image);
    return image;
  };
}
export {
  adjust,
  cashier,
  catalogs,
  money,
  productPhotos,
  scan,
  totals
};
