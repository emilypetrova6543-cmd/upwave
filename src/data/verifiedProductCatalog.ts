export type ProductLevel = 'normal' | 'silver' | 'gold' | 'platinum' | 'diamond';
export type ProductCategory = 'outdoor' | 'eyewear' | 'kitchen' | 'cleaning' | 'electronics' | 'home' | 'office' | 'personal-care';

export interface VerifiedProduct {
  name: string;
  price: number;
  desc: string;
  img: string;
  category: ProductCategory;
}

function getProductCategory(name: string): ProductCategory {
  const value = name.toLowerCase();
  if (/glasses|frames|sunglasses|goggles|eyewear|reading glasses|mask/.test(value)) return 'eyewear';
  if (/backpack|boots|tent|jacket|vest|hiking|camping|riding|trail|flotation|duffel|work shoes|combat/.test(value)) return 'outdoor';
  if (/clean|mop|broom|brush|vacuum|purifier|toilet|scrub|bleach|dish soap|surface spray/.test(value)) return 'cleaning';
  if (/speaker|viewer|headset|binocular|wristwatch|camera/.test(value)) return 'electronics';
  if (/tie-down|tool set|tools|socket|ratchet|welding/.test(value)) return 'home';
  if (/face care|serum|jewelry|necklace/.test(value)) return 'personal-care';
  if (/drafting|compass|stationery|notebook|pen/.test(value)) return 'office';
  if (/organizer|storage|rack|cart|shelf/.test(value)) return 'home';
  if (/kettle|utensil|spoon|flatware|cutlery|knife|scale|mug|cookware|pressure cooker|blender|microwave|salad server|prep set/.test(value)) return 'kitchen';
  return 'home';
}

const product = (index: number, name: string, price: number, extension = 'jpg'): VerifiedProduct => ({
  name,
  price,
  desc: name,
  img: `/images/products/product-${String(index).padStart(4, '0')}.${extension}`,
  category: getProductCategory(name),
});

function seededShuffle<T>(items: T[], seed: number): T[] {
  let state = seed;
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    state = (state * 16807) % 2147483647;
    const index = Math.floor(((state - 1) / 2147483646) * (i + 1));
    [result[i], result[index]] = [result[index], result[i]];
  }
  return result;
}

export function sampleMixedProducts(products: VerifiedProduct[], count: number, seed: number): VerifiedProduct[] {
  const byCategory = new Map<ProductCategory, VerifiedProduct[]>();
  for (const item of products) {
    const category = byCategory.get(item.category) ?? [];
    category.push(item);
    byCategory.set(item.category, category);
  }

  const categories = seededShuffle(Array.from(byCategory.keys()), seed);
  const queues = new Map(categories.map((category, index) => [
    category,
    seededShuffle(byCategory.get(category) ?? [], seed + index + 1),
  ]));
  const mixed: VerifiedProduct[] = [];

  while (mixed.length < count) {
    let added = false;
    for (const category of categories) {
      const item = queues.get(category)?.shift();
      if (item) {
        mixed.push(item);
        added = true;
        if (mixed.length === count) break;
      }
    }
    if (!added) break;
  }

  return seededShuffle(mixed, seed + 7919);
}

const normalProducts = [
  product(261, 'Natural Wood Salad Server Set', 32),
  product(437, 'Black Acetate Optical Frames', 34),
  product(453, 'Compact Mop and Broom Set', 35),
  product(262, 'Digital Kitchen Scale', 35),
  product(476, 'Classic Black Sunglasses', 35),
  product(298, 'Compact Glass Electric Kettle', 35),
  product(435, 'Long-Handle Utility Brush', 30),
  product(7, 'Blue High-Visibility Work Vest', 32),
  product(273, 'Red Silicone Spatula Set', 32),
  product(439, 'Multi-Color Cleaning Brush Set', 30),
  product(290, 'Red Ceramic Mug Set', 30),
  product(491, 'Black Rectangular Sunglasses', 35, 'png'),
  product(267, 'Pastel Silicone Utensil Set', 33),
  product(471, 'Multi-Surface Cleaning Gel', 28),
  product(464, 'Wraparound Safety Goggles', 30),
  product(299, 'Countertop Dish-Drying Rack', 34),
  product(445, 'Household Bleach Cleaner', 28),
  product(287, 'Wooden Spoon and Spatula Set', 29),
  product(467, 'Botanical Face Care Kit', 32),
  product(303, 'Clear-Body Electric Kettle', 35),
  product(478, 'Three-Pair Sunglasses Set', 35),
  product(302, 'Red Silicone Kitchen Utensils', 32),
  product(451, 'Dish Soap Bottle', 28),
  product(288, 'Reflective Work Jacket', 38),
  product(270, 'Bamboo Kitchen Utensil Kit', 34),
  product(480, 'Brown Optical Frames', 35),
  product(312, 'Stainless Steel Tea Kettle', 36),
  product(337, 'Reusable Scouring Sponge Set', 28),
  product(328, 'Bright Silicone Spatula Set', 30),
  product(326, 'Disinfecting Surface Cleaner', 28),
  product(316, 'Compact Stainless Kitchen Tool Set', 33),
  product(442, 'Precision Drafting Compass Set', 35),
  product(411, 'Three-Tier Utility Storage Rack', 35),
  product(434, 'Rolling Bathroom Storage Cart', 35),
  product(277, 'Gold-Finish Serving Spoon Set', 30),
  product(263, 'Silicone Cooking Utensil Set', 34),
  product(438, 'Tortoiseshell Optical Frames', 35),
  product(542, 'Gray Toilet Brush Set', 30),
  product(449, 'Four-Tier Pantry Organizer', 35),
  product(404, 'Stainless Electric Kettle', 36),
  product(399, 'Indoor Angle Broom', 30),
  product(450, 'Stainless Serving Spoon Set', 32),
  product(499, 'Household Surface Cleaner', 28),
  product(505, 'Gold-Rim Optical Frames', 35),
  product(343, 'White Spray Mop', 35),
];

const silverProducts = [
  product(2, 'Black Lug-Sole Combat Boots', 54),
  product(4, 'Brown Leather Hiking Boots', 52),
  product(477, 'Black Rectangle Optical Frames', 50),
  product(8, 'Tan Leather Work Boots', 54),
  product(11, 'Tall Riding Boots', 52),
  product(402, 'Compact Canister Vacuum', 54),
  product(14, 'Black Trail Backpack', 50),
  product(17, 'Black Duty Boots', 54),
  product(479, 'Green Frame Sunglasses', 48),
  product(20, 'Tall Trekking Backpack', 54),
  product(24, 'Blue Hiking Daypack', 52),
  product(28, 'Turquoise Trail Running Shoes', 54),
  product(30, 'Black 60L Trekking Backpack', 54),
  product(38, 'Brown Waterproof Work Boots', 54),
  product(45, 'Green Hiking Backpack', 54),
  product(46, 'Black Lace-Up Work Boots', 54),
  product(489, 'Black Wire-Rim Optical Frames', 52, 'png'),
  product(503, 'Slim Black Metal Frames', 50),
  product(504, 'Foldable Reading Glasses', 48),
  product(508, 'Polarized Sport Sunglasses', 50),
  product(242, 'Wood-Block Kitchen Knife Set', 52),
  product(188, 'Compact Electric Pressure Cooker', 54),
  product(210, 'Stainless Whistling Tea Kettle', 48),
  product(226, 'Stainless Pour-Over Tea Kettle', 50),
  product(246, 'Nonstick Cookware Set', 54),
  product(412, '4.6-Meter Ratchet Tie-Down Kit', 50),
  product(431, 'Hand Tool Assortment Set', 54),
  product(475, 'Impact-Resistant Welding Glasses', 48),
  product(513, 'Round Polarized Sunglasses', 50),
  product(514, 'Brown Tortoiseshell Frames', 50),
  product(516, 'Impact-Resistant Safety Goggles', 50),
  product(543, 'Black Optical Frames', 50),
  product(545, 'Swimming Goggles', 45),
  product(539, 'Round Black Safety Goggles', 50),
  product(496, 'Adult Scuba Diving Mask', 50),
  product(538, 'Green Shade Welding Goggles', 50),
  product(531, 'Metallic Reading Glasses', 50),
  product(43, 'Blue Flotation Life Vest', 48),
  product(57, 'Insulated Brown Work Boots', 54),
  product(60, 'Yellow Leather Work Boots', 54),
  product(13, 'Black Commuter Duffel Bag', 50),
  product(521, 'Mixed Optical Frames Set', 50),
  product(23, 'Red Flotation Life Vest', 48),
  product(463, 'Stainless Serving Flatware Set', 48),
  product(32, 'Blue Safety Work Shoes', 52),
  product(522, 'Three-Pair Eyewear Set', 52),
  product(526, 'Tortoiseshell Optical Frames', 50),
  product(527, 'Brown Acetate Frames', 50),
  product(529, 'Red Optical Frames', 50),
  product(544, 'Classic Black Optical Frames', 50),
];

const midTierProducts = [
  product(1, 'Olive 30L Hiking Backpack', 64),
  product(509, 'Black Rectangular Optical Frames', 64),
  product(3, 'Navy Reflective Work Jacket', 65),
  product(532, 'Gold-Tone Statement Ring Set', 65),
  product(533, 'Lightweight Prescription Frames', 65),
  product(6, 'Two-Person Backpacking Shelter', 66),
  product(414, '2.1 Computer Speaker System', 66),
  product(510, 'Thin-Rim Optical Glasses', 64),
  product(9, '50L Technical Hiking Pack', 65),
  product(433, 'Portable HEPA Air Purifier', 65),
  product(536, 'Blue-Light Optical Frames', 64),
  product(31, 'Compact Dome Camping Tent', 64),
  product(709, 'Countertop Blender', 66),
  product(541, 'Clear-Lens Shop Safety Glasses', 64),
  product(33, 'Waterproof High-Visibility Jacket', 66),
  product(620, 'Black Acetate Logo-Detail Sunglasses', 64),
  product(520, 'Gold-Tone Chain Jewelry Set', 65),
  product(35, 'Two-Person Trail Camping Tent', 64),
  product(534, 'Brown Protective Eyewear', 64),
  product(39, 'Reflective Waterproof Work Jacket', 66),
  product(546, 'Classic Square Optical Frames', 64),
  product(793, 'Analog Wristwatch', 65),
  product(44, 'Four-Person Cabin Camping Tent', 66),
  product(550, 'Wire-Rim Reading Glasses', 62),
  product(53, 'Canvas Bell Camping Tent', 66),
  product(553, 'Minimalist Black Eyeglass Frames', 64),
  product(61, 'Green Dome Camping Tent', 66),
  product(554, 'Three-Pair Optical Frame Set', 66),
  product(68, 'Black Leather Ankle Boots', 64),
  product(555, 'Thick Acetate Eyeglasses', 64),
  product(73, 'Navy Insulated Work Jacket', 65),
  product(556, 'Lightweight Multi-Frame Set', 65),
  product(78, 'Single-Burner Camping Stove', 64),
  product(557, 'Tortoiseshell Optical Frames', 64),
  product(79, 'Black Leather Work Boots', 65),
  product(559, 'Classic Black Eyeglasses', 64),
  product(82, 'Black Hiking Boots with Contrast Trim', 66),
  product(562, 'Oversized Black Optical Frames', 64),
  product(83, 'Compact Snow-Camping Tent', 66),
  product(563, 'Rimless Reading Glasses', 62),
  product(84, 'Green Trail Shelter Tent', 64),
  product(574, 'Blue-Light Computer Glasses', 64),
  product(488, 'Personal Video Viewer Headset', 65),
  product(575, 'Black Acetate Frames', 65),
  product(384, 'Programmable Drip Coffee Maker', 65),
  product(576, 'Mirrored Sport Sunglasses', 64),
  product(383, '24-Piece Socket and Ratchet Set', 66),
  product(577, 'Rectangular Blue-Light Glasses', 64),
  product(92, 'Compact Countertop Microwave Oven', 66),
  product(578, 'Green-Lens Sunglasses', 64),
  product(102, 'Brown Steel-Toe Boots', 66),
  product(581, 'Blue Optical Frames', 64),
  product(104, 'Black Leather Lace-Up Safety Boots', 66),
  product(583, 'Lightweight Optical Frames', 64),
  product(106, 'Black Travel Backpack', 66),
  product(586, 'Silver-Tone Optical Frames', 64),
  product(94, 'Gray Urban Travel Backpack', 64),
  product(587, 'Tortoiseshell Eyeglasses', 65),
  product(619, 'Silver Necklace and Jewelry Set', 65),
  product(592, 'Matte Black Optical Frames', 64),
  product(95, 'Black Trail Running Shoes', 64),
  product(615, 'Lightweight Rimless Frames', 64),
  product(97, 'Brown Outdoor Work Shoes', 64),
  product(616, 'Polarized Sunglasses', 64),
  product(101, 'Black Tactical Boots', 66),
];

export const verifiedProductCatalog: Record<ProductLevel, VerifiedProduct[]> = {
  normal: normalProducts,
  silver: silverProducts,
  gold: midTierProducts.slice(0, 55),
  platinum: midTierProducts.slice(0, 60),
  diamond: midTierProducts,
};
