import { Coupon, FoodItem } from "./marketplace.model";

/**
 * Default catalogue so the marketplace is not empty on first run.
 * Seeded lazily by GET /marketplace/foods when the collection is empty.
 * Prices in BDT (৳). `image` is an emoji placeholder (no external URLs).
 */
export const SEED_FOODS = [
  { name: "Chicken Biryani", description: "Fragrant basmati layered with spiced chicken, served with raita.", price: 280, category: "Biryani", kitchenName: "Dhaka Home Kitchen", image: "🍗", rating: 4.8, prepTimeMins: 25, tags: ["spicy", "bestseller"] },
  { name: "Beef Tehari", description: "Old Dhaka style tehari with tender beef and mustard oil.", price: 320, category: "Biryani", kitchenName: "Puran Dhaka Eats", image: "🍛", rating: 4.7, prepTimeMins: 30, tags: ["spicy"] },
  { name: "Mutton Kacchi", description: "Slow-cooked mutton kacchi biryani with potato and borhani.", price: 450, category: "Biryani", kitchenName: "Puran Dhaka Eats", image: "🍖", rating: 4.9, prepTimeMins: 35, tags: ["bestseller", "premium"] },
  { name: "Beef Burger", description: "Smashed beef patty, cheddar, house sauce, brioche bun.", price: 350, category: "Fast Food", kitchenName: "Burger Barn", image: "🍔", rating: 4.6, prepTimeMins: 15, tags: ["bestseller"] },
  { name: "Chicken Shawarma", description: "Garlic sauce, pickles and grilled chicken wrapped in pita.", price: 220, category: "Fast Food", kitchenName: "Burger Barn", image: "🌯", rating: 4.5, prepTimeMins: 12, tags: [] },
  { name: "Margherita Pizza (8\")", description: "Wood-fired crust, tomato, mozzarella and basil.", price: 499, category: "Fast Food", kitchenName: "Oven Story", image: "🍕", rating: 4.7, prepTimeMins: 20, tags: ["vegetarian"] },
  { name: "Grilled Chicken Salad", description: "Char-grilled chicken, greens, egg and yogurt dressing.", price: 300, category: "Healthy", kitchenName: "Green Bowl", image: "🥗", rating: 4.6, prepTimeMins: 15, tags: ["healthy", "high-protein"] },
  { name: "Quinoa Buddha Bowl", description: "Quinoa, roasted vegetables, chickpeas and tahini.", price: 380, category: "Healthy", kitchenName: "Green Bowl", image: "🥙", rating: 4.5, prepTimeMins: 18, tags: ["healthy", "vegetarian"] },
  { name: "Fish Curry & Rice", description: "Home-style rui fish curry with steamed rice and dal.", price: 260, category: "Healthy", kitchenName: "Dhaka Home Kitchen", image: "🐟", rating: 4.7, prepTimeMins: 25, tags: ["home-style"] },
  { name: "Fuchka (10 pc)", description: "Crisp shells, spiced potato, tamarind water and egg.", price: 120, category: "Snacks", kitchenName: "Street Bites", image: "🧆", rating: 4.8, prepTimeMins: 10, tags: ["spicy", "bestseller"] },
  { name: "Mishti Doi", description: "Traditional sweet curd in a clay pot.", price: 150, category: "Dessert", kitchenName: "Sweet House", image: "🍮", rating: 4.9, prepTimeMins: 5, tags: ["vegetarian"] },
  { name: "Borhani", description: "Spiced yogurt drink — the biryani partner.", price: 80, category: "Drinks", kitchenName: "Puran Dhaka Eats", image: "🥛", rating: 4.6, prepTimeMins: 5, tags: [] },
  { name: "Cold Coffee", description: "Blended iced coffee with a scoop of vanilla.", price: 180, category: "Drinks", kitchenName: "Oven Story", image: "🧋", rating: 4.5, prepTimeMins: 8, tags: [] },
];

export const seedFoodsIfEmpty = async () => {
  const count = await FoodItem.estimatedDocumentCount();
  if (count === 0) {
    await FoodItem.insertMany(SEED_FOODS);
  }
};

/** Built-in coupons. SAVORIA10: 10% off, max ৳150. FIRST50: ৳50 off, min subtotal ৳300. */
export const SEED_COUPONS = [
  { code: "SAVORIA10", type: "percent", value: 10, maxDiscount: 150, minSubtotal: 0 },
  { code: "FIRST50", type: "flat", value: 50, minSubtotal: 300 },
];

/**
 * Ensure the built-in coupons exist without resetting usageCount on
 * coupons that are already in the database ($setOnInsert only).
 */
export const seedCoupons = async () => {
  // Rename legacy FORKFUL10 -> SAVORIA10 in existing DBs: the upserts
  // below add SAVORIA10 (idempotent, $setOnInsert); retire the old code.
  await Coupon.updateOne(
    { code: "FORKFUL10" },
    { $set: { isActive: false } }
  );
  await Promise.all(
    SEED_COUPONS.map((coupon) =>
      Coupon.updateOne(
        { code: coupon.code },
        { $setOnInsert: { ...coupon, usageCount: 0, isActive: true } },
        { upsert: true }
      )
    )
  );
};
