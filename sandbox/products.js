// Shared product catalogue + cart helpers for shop.html and checkout.html.
const PRODUCTS = [
  { id: 1, name: 'Mechanical Keyboard', price: 89, inStock: true },
  { id: 2, name: 'Wireless Mouse', price: 29, inStock: true },
  { id: 3, name: 'USB-C Cable', price: 9, inStock: true },
  { id: 4, name: '4K Monitor', price: 329, inStock: false },
  { id: 5, name: 'Noise-cancelling Headphones', price: 199, inStock: true },
  { id: 6, name: 'Laptop Stand', price: 39, inStock: false },
];

function money(n) {
  return '$' + n.toFixed(2);
}

function loadCart() {
  try { return JSON.parse(sessionStorage.getItem('cart') || '[]'); } catch { return []; }
}

function saveCart(ids) {
  sessionStorage.setItem('cart', JSON.stringify(ids));
}

function productById(id) {
  return PRODUCTS.find((p) => p.id === id);
}
