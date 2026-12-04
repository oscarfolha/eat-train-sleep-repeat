/**
 * Extra nutrients for the builtin foods, keyed by seed key:
 * [fiber g, sugars g, saturated fat g, sodium mg] per 100 g / 100 ml, or per
 * piece for `unit` foods. Source: USDA FoodData Central, SR Legacy (April 2018,
 * public domain). ml and piece values are scaled by the seed's energy, so they
 * match the seed's own serving. Home-cooked
 * staples use the "without salt" records. `null` = no close SR Legacy record; a single
 * `null` field = USDA has no value for that nutrient.
 */
export type SeedNutrients = readonly [
  fiber: number | null,
  sugar: number | null,
  satFat: number | null,
  sodiumMg: number | null,
];

export const SEED_NUTRIENTS: Readonly<Record<string, SeedNutrients | null>> = {
  oats: [10.1, 1.0, 1.1, 6], // FDC 173904 Cereals, oats, regular and quick, not fortified, dry
  'rice-white-cooked': [0.4, 0.1, 0.1, 1], // FDC 168878 Rice, white, long-grain, regular, enriched, cooked
  'rice-white-dry': [1.3, 0.1, 0.2, 5], // FDC 168877 Rice, white, long-grain, regular, raw, enriched
  'rice-brown-cooked': [1.6, 0.2, 0.3, 4], // FDC 169704 Rice, brown, long-grain, cooked
  'rice-basmati-cooked': [0.9, 0.1, 0.1, 2], // FDC 169708 Rice, white, long-grain, parboiled, enriched, cooked
  'pasta-cooked': [1.8, 0.6, 0.2, 1], // FDC 169737 Pasta, cooked, enriched, without added salt
  'pasta-dry': [3.2, 2.7, 0.3, 6], // FDC 169736 Pasta, dry, enriched
  'pasta-wholewheat-cooked': [3.9, 0.8, 0.2, 4], // FDC 168910 Pasta, whole-wheat, cooked
  'quinoa-cooked': [2.8, 0.9, 0.2, 7], // FDC 168917 Quinoa, cooked
  'couscous-cooked': [1.4, 0.1, 0.0, 5], // FDC 169700 Couscous, cooked
  'bulgur-cooked': [4.5, 0.1, 0.0, 5], // FDC 170287 Bulgur, cooked
  'bread-white': [2.7, 5.7, 0.7, 490], // FDC 174924 Bread, white, commercially prepared (includes soft bread crumbs)
  'bread-wholemeal': [6.0, 4.3, 0.7, 455], // FDC 172688 Bread, whole-wheat, commercially prepared
  'bread-rye': [5.8, 3.9, 0.6, 603], // FDC 172684 Bread, rye
  'bread-sourdough': [2.2, 4.6, 0.5, 602], // FDC 172675 Bread, french or vienna (includes sourdough)
  'bread-roll': [1.8, 7.3, 0.8, 494], // FDC 172796 Rolls, hamburger or hotdog, plain
  'toast-bread': [2.9, 6.2, 0.8, 537], // FDC 174925 Bread, white, commercially prepared, toasted
  'tortilla-wheat': [3.5, 3.7, 2.9, 736], // FDC 175037 Tortillas, ready-to-bake or -fry, flour, refrigerated
  'rice-cake': [4.2, 0.9, 0.6, 26], // FDC 170250 Snacks, rice cakes, brown rice, plain, unsalted
  granola: [8.9, 19.8, 4.0, 26], // FDC 171646 Cereals ready-to-eat, granola, homemade
  cornflakes: [2.7, 7.8, 0.2, 571], // FDC 174648 Cereals ready-to-eat, RALSTON Corn Flakes
  muesli: [9.7, 23.6, 0.8, 245], // FDC 169077 Cereals ready-to-eat, wheat and bran, presweetened with nuts and fruits
  'potato-boiled': [1.8, 0.9, 0.0, 4], // FDC 170438 Potatoes, boiled, cooked in skin, flesh, without salt
  'potato-baked': [2.2, 1.2, 0.0, 10], // FDC 170093 Potatoes, baked, flesh and skin, without salt
  'sweet-potato-baked': [3.3, 6.5, 0.1, 36], // FDC 168483 Sweet potato, cooked, baked in skin, flesh, without salt
  fries: [2.3, 0.3, 1.1, 391], // FDC 170437 Potatoes, french fried, crinkle or regular cut, salt added in processing, frozen, oven-heated
  'wheat-flour': [2.7, 0.3, 0.2, 2], // FDC 169761 Wheat flour, white, all-purpose, unenriched
  'chicken-breast-cooked': [0.0, 0.0, 1.0, 74], // FDC 171477 Chicken, broilers or fryers, breast, meat only, cooked, roasted
  'chicken-breast-raw': [0.0, 0.0, 0.6, 45], // FDC 171077 Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw
  'chicken-thigh-cooked': [0.0, 0.0, 4.1, 102], // FDC 173625 Chicken, broilers or fryers, thigh, meat and skin, cooked, roasted
  'turkey-breast-cooked': [0.0, 0.0, 0.6, 99], // FDC 171496 Turkey, whole, breast, meat only, cooked, roasted
  'turkey-ham': [0.0, 0.5, 0.5, 1038], // FDC 168092 Ham, turkey, sliced, extra lean, prepackaged or deli
  'beef-steak-cooked': [0.0, 0.0, 4.1, 58], // FDC 169458 Beef, top sirloin, steak, separable lean and fat, trimmed to 0" fat, choice, cooked, broiled
  'beef-mince-5-cooked': [0.0, 0.0, 2.6, 71], // FDC 171792 Beef, ground, 95% lean meat / 5% fat, patty, cooked, pan-broiled
  'beef-mince-20-cooked': [0.0, 0.0, 6.2, 67], // FDC 171800 Beef, ground, 80% lean meat / 20% fat, loaf, cooked, baked
  'pork-loin-cooked': [0.0, 0.0, 3.5, 58], // FDC 168233 Pork, fresh, loin, whole, separable lean only, cooked, roasted
  'ham-cooked': [0.0, 0.0, 1.8, 1203], // FDC 167871 Pork, cured, ham, boneless, extra lean (approximately 5% fat), roasted
  'bacon-cooked': [0.0, 0.0, 14.2, 2193], // FDC 167914 Pork, cured, bacon, cooked, baked
  chorizo: null, // no close USDA SR Legacy match
  'sausage-pork': [0.0, 1.1, 8.8, 814], // FDC 174578 Pork sausage, link/patty, cooked, pan-fried
  'lamb-cooked': [0.0, 0.0, 6.9, 66], // FDC 174312 Lamb, leg, whole (shank and sirloin), separable lean and fat, trimmed to 1/4" fat, choice, cooked, roasted
  'salmon-cooked': [0.0, 0.0, 2.4, 61], // FDC 175168 Fish, salmon, Atlantic, farmed, cooked, dry heat
  'tuna-canned-water': [0.0, 0.0, 0.2, 50], // FDC 171986 Fish, tuna, light, canned in water, without salt, drained solids
  'tuna-canned-oil': [0.0, 0.0, 1.5, 416], // FDC 173708 Fish, tuna, light, canned in oil, drained solids
  'cod-cooked': [0.0, 0.0, 0.2, 78], // FDC 171956 Fish, cod, Atlantic, cooked, dry heat
  'hake-cooked': [0.0, 0.0, 0.4, 132], // FDC 175161 Fish, whiting, mixed species, cooked, dry heat
  'sardines-canned': [0.0, 0.0, 1.5, 307], // FDC 175139 Fish, sardine, Atlantic, canned in oil, drained solids with bone
  'mackerel-cooked': [0.0, null, 4.2, 83], // FDC 175120 Fish, mackerel, Atlantic, cooked, dry heat
  'shrimp-cooked': [null, null, 0.1, 111], // FDC 175180 Crustaceans, shrimp, cooked
  'octopus-cooked': [0.0, 0.0, 0.5, 460], // FDC 174249 Mollusks, octopus, common, cooked, moist heat
  'bacalhau-soaked': null, // no close USDA SR Legacy match
  'egg-large': [0.0, 0.2, 1.6, 71], // FDC 171287 Egg, whole, raw, fresh
  'egg-whole': [0.0, 0.4, 3.1, 142], // FDC 171287 Egg, whole, raw, fresh
  'egg-white': [0.0, 0.7, 0.0, 166], // FDC 172183 Egg, white, raw, fresh
  'milk-whole': [0.0, 5.0, 1.9, 43], // FDC 171265 Milk, whole, 3.25% milkfat, with added vitamin D
  'milk-semi': [0.0, 4.8, 1.2, 44], // FDC 171267 Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D
  'milk-skim': [0.0, 5.1, 0.1, 42], // FDC 171269 Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)
  'yogurt-greek-plain': [0.0, 4.0, 2.4, 35], // FDC 171304 Yogurt, Greek, plain, whole milk
  'yogurt-greek-0': [0.0, 3.2, 0.1, 36], // FDC 170894 Yogurt, Greek, plain, nonfat
  'yogurt-plain': [0.0, 4.7, 2.1, 46], // FDC 171284 Yogurt, plain, whole milk
  'yogurt-plain-lowfat': [0.0, 7.0, 1.0, 70], // FDC 170886 Yogurt, plain, low fat
  skyr: [0.0, 3.2, 0.1, 36], // FDC 170894 Yogurt, Greek, plain, nonfat
  quark: null, // no close USDA SR Legacy match
  'cottage-cheese': [0.0, 2.7, 1.7, 315], // FDC 172179 Cheese, cottage, creamed, large or small curd
  'cheese-cheddar': [0.0, 0.5, 18.9, 653], // FDC 173414 Cheese, cheddar
  'cheese-mozzarella': [0.0, 0.0, 13.9, 486], // FDC 170845 Cheese, mozzarella, whole milk
  'cheese-fresh': null, // no close USDA SR Legacy match
  'cheese-parmesan': [0.0, 0.9, 17.4, 1696], // FDC 173431 Cheese, parmesan, shredded
  'cheese-feta': [0.0, 0.0, 13.3, 1139], // FDC 173420 Cheese, feta
  'cheese-gouda': [0.0, 2.2, 17.6, 819], // FDC 171241 Cheese, gouda
  'cheese-light-slices': null, // no close USDA SR Legacy match
  butter: [0.0, 0.1, 51.4, 643], // FDC 173410 Butter, salted
  'cream-cooking': [0.0, 3.7, 10.2, 72], // FDC 170857 Cream, fluid, light (coffee cream or table cream)
  'whey-protein': [3.1, 0.0, 0.8, 156], // FDC 173180 Beverages, Protein powder whey based
  'soy-drink': [0.6, 0.4, 0.1, 61], // FDC 173768 Soymilk, original and vanilla, light, unsweetened, with added calcium, vitamins A and D
  'oat-drink': null, // no close USDA SR Legacy match
  'almond-drink': [0.2, 0.8, 0.1, 72], // FDC 174832 Beverages, almond milk, unsweetened, shelf stable
  'chickpeas-cooked': [7.6, 4.8, 0.3, 7], // FDC 173757 Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt
  'lentils-cooked': [7.9, 1.8, 0.1, 2], // FDC 172421 Lentils, mature seeds, cooked, boiled, without salt
  'black-beans-cooked': [8.7, 0.3, 0.1, 1], // FDC 173735 Beans, black, mature seeds, cooked, boiled, without salt
  'kidney-beans-cooked': [7.4, 0.3, 0.1, 2], // FDC 175194 Beans, kidney, red, mature seeds, cooked, boiled, without salt
  'peas-green': [5.5, 5.9, 0.0, 3], // FDC 170420 Peas, green, cooked, boiled, drained, without salt
  edamame: [5.2, 2.2, 0.6, 6], // FDC 168411 Edamame, frozen, prepared
  'tofu-firm': [2.3, null, 1.3, 14], // FDC 172475 Tofu, raw, firm, prepared with calcium sulfate
  tempeh: [null, null, 2.5, 9], // FDC 174272 Tempeh
  hummus: [4.0, 0.3, 1.1, 242], // FDC 172454 Hummus, home prepared
  broccoli: [3.3, 1.4, 0.1, 41], // FDC 169967 Broccoli, cooked, boiled, drained, without salt
  spinach: [2.2, 0.4, 0.1, 79], // FDC 168462 Spinach, raw
  lettuce: [1.3, 0.8, 0.0, 28], // FDC 169249 Lettuce, green leaf, raw
  'mixed-salad': [2.1, 1.2, 0.0, 8], // FDC 169247 Lettuce, cos or romaine, raw
  tomato: [1.2, 2.6, 0.0, 5], // FDC 170457 Tomatoes, red, ripe, raw, year round average
  cucumber: [0.5, 1.7, 0.0, 2], // FDC 168409 Cucumber, with peel, raw
  carrot: [2.8, 4.7, 0.0, 69], // FDC 170393 Carrots, raw
  'bell-pepper': [2.1, 4.2, 0.1, 4], // FDC 170108 Peppers, sweet, red, raw
  onion: [1.7, 4.2, 0.0, 4], // FDC 170000 Onions, raw
  zucchini: [1.0, 2.5, 0.1, 8], // FDC 169291 Squash, summer, zucchini, includes skin, raw
  'green-beans': [3.2, 3.6, 0.1, 1], // FDC 169141 Beans, snap, green, cooked, boiled, drained, without salt
  cauliflower: [2.3, 2.1, 0.1, 15], // FDC 170397 Cauliflower, cooked, boiled, drained, without salt
  mushrooms: [1.0, 2.0, 0.1, 5], // FDC 169251 Mushrooms, white, raw
  asparagus: [2.0, 1.3, 0.0, 14], // FDC 168390 Asparagus, cooked, boiled, drained
  'corn-sweet': [2.4, 4.5, 0.2, 1], // FDC 169999 Corn, sweet, yellow, cooked, boiled, drained, without salt
  pumpkin: [1.1, 2.1, 0.0, 1], // FDC 168449 Pumpkin, cooked, boiled, drained, without salt
  eggplant: [2.5, 3.2, 0.0, 1], // FDC 169229 Eggplant, cooked, boiled, drained, without salt
  cabbage: [1.9, 2.8, 0.0, 8], // FDC 169976 Cabbage, cooked, boiled, drained, without salt
  'vegetable-soup': [0.5, null, 0.3, 299], // FDC 172913 Soup, minestrone, canned, prepared with equal volume water
  banana: [2.6, 12.2, 0.1, 1], // FDC 173944 Bananas, raw
  apple: [2.4, 10.4, 0.0, 1], // FDC 171688 Apples, raw, with skin
  pear: [3.1, 9.8, 0.0, 1], // FDC 169118 Pears, raw
  orange: [2.4, 9.3, 0.0, 0], // FDC 169097 Oranges, raw, all commercial varieties
  tangerine: [1.8, 10.6, 0.0, 2], // FDC 169105 Tangerines, (mandarin oranges), raw
  strawberries: [2.0, 4.9, 0.0, 1], // FDC 167762 Strawberries, raw
  blueberries: [2.4, 10.0, 0.0, 1], // FDC 171711 Blueberries, raw
  raspberries: [6.5, 4.4, 0.0, 1], // FDC 167755 Raspberries, raw
  grapes: [0.9, 15.5, 0.1, 2], // FDC 174683 Grapes, red or green (European type, such as Thompson seedless), raw
  kiwi: [3.0, 9.0, 0.0, 3], // FDC 168153 Kiwifruit, green, raw
  pineapple: [1.4, 9.8, 0.0, 1], // FDC 169124 Pineapple, raw, all varieties
  mango: [1.6, 13.7, 0.1, 1], // FDC 169910 Mangos, raw
  watermelon: [0.4, 6.2, 0.0, 1], // FDC 167765 Watermelon, raw
  melon: [0.9, 7.9, 0.1, 16], // FDC 169092 Melons, cantaloupe, raw
  peach: [1.5, 8.4, 0.0, 0], // FDC 169928 Peaches, yellow, raw
  avocado: [6.7, 0.7, 2.1, 7], // FDC 171705 Avocados, raw, all commercial varieties
  'dates-dried': [8.0, 63.4, 0.0, 2], // FDC 171726 Dates, deglet noor
  raisins: [6.8, null, 0.2, 28], // FDC 168166 Raisins, seeded
  'orange-juice': [0.2, 8.4, 0.0, 1], // FDC 169098 Orange juice, raw
  almonds: [12.5, 4.3, 3.8, 1], // FDC 170567 Nuts, almonds
  walnuts: [6.7, 2.6, 6.1, 2], // FDC 170187 Nuts, walnuts, english
  cashews: [3.3, 5.9, 7.8, 12], // FDC 170162 Nuts, cashew nuts, raw
  peanuts: [8.5, 4.7, 6.3, 18], // FDC 172430 Peanuts, all types, raw
  'peanut-butter': [5.0, 10.5, 10.3, 426], // FDC 174266 Peanut butter, smooth style, with salt
  'chia-seeds': [34.4, null, 3.3, 16], // FDC 170554 Seeds, chia seeds, dried
  flaxseed: [27.3, 1.6, 3.7, 30], // FDC 169414 Seeds, flaxseed
  'olive-oil': [0.0, 0.0, 12.9, 2], // FDC 171413 Oil, olive, salad or cooking
  'olive-oil-tbsp': [0.0, 0.0, 1.9, 0], // FDC 171413 Oil, olive, salad or cooking
  'sunflower-oil': [0.0, 0.0, 9.4, 0], // FDC 171017 Oil, sunflower, linoleic (less than 60%)
  olives: [1.6, 0.0, 2.3, 735], // FDC 169094 Olives, ripe, canned (small-extra large)
  'dark-chocolate-70': [10.9, 24.0, 24.5, 20], // FDC 170273 Chocolate, dark, 70-85% cacao solids
  honey: [0.2, 82.1, 0.0, 4], // FDC 169640 Honey
  jam: [1.1, 48.5, 0.0, 32], // FDC 169641 Jams and preserves
  sugar: [0.0, 99.8, 0.0, 1], // FDC 169655 Sugars, granulated
  'tomato-sauce': [1.5, 3.6, 0.0, 474], // FDC 170054 Tomato products, canned, sauce
  ketchup: [0.3, 21.3, 0.0, 907], // FDC 168556 Catsup
  mayonnaise: [0.0, 0.6, 11.7, 635], // FDC 171009 Salad dressing, mayonnaise, regular
  pesto: [1.7, 1.9, 7.4, 998], // FDC 171580 Sauce, pesto, ready-to-serve, shelf stable
  'coffee-black': [0.0, 0.0, 0.0, 2], // FDC 171890 Beverages, coffee, brewed, prepared with tap water
  'tea-unsweetened': [0.0, 0.0, 0.0, 3], // FDC 173227 Beverages, tea, black, brewed, prepared with tap water
  cola: [0.0, 9.9, 0.0, 3], // FDC 174852 Beverages, carbonated, cola, regular
  beer: [0.0, 0.0, 0.0, 4], // FDC 168746 Alcoholic beverage, beer, regular, all
  'wine-red': [0.0, 0.6, 0.0, 4], // FDC 173190 Alcoholic beverage, wine, table, red
  'protein-bar': null, // no close USDA SR Legacy match
};
