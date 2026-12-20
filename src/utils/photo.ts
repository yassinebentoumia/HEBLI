import type { Product } from "@/types";

// Display-only fallbacks for the original seed catalog; never persisted in orders.
const names = [
  "Signature Espresso",
  "Double Espresso",
  "Classic Cappuccino",
  "Caramel Cappuccino",
  "Vanilla Latte",
  "Hazelnut Latte",
  "Matcha Latte",
  "Earl Grey Tea",
  "Moroccan Mint Tea",
  "Chamomile Honey",
  "Tiramisu",
  "Chocolate Croissant",
  "Iced Caramel Macchiato",
  "Cold Brew",
  "Strawberry Frappé",
  "Mocha Frappuccino",
];
export function photo(p: Product) {
  const index = names.indexOf(p.name);
  return p.image || (index >= 0 ? `/p${index + 1}.webp` : "");
}
