import { useState, useRef, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { sampleMixedProducts, verifiedProductCatalog, type VerifiedProduct } from '@/data/verifiedProductCatalog';
import { Plus, Trash2, Package, Image as ImageIcon, Edit, Users } from 'lucide-react';
import { toast } from 'sonner';

interface Product {
  id: string;
  name: string;
  image: string;
  price: number;
  description: string;
  commission: number;
  assigned: number;
  total: number;
}

export interface PremiumProduct {
  id: string;
  name: string;
  image: string;
  price: number;
  commission: number;
  description: string;
  // Second product in the combo
  name2: string;
  image2: string;
  price2: number;
}

type GroupProducts = Product[];
type DayData = { a: GroupProducts; b: GroupProducts };
type WarehouseData = Record<MembershipLevel, Record<number, DayData>>;
type PremiumWarehouseData = Record<MembershipLevel, PremiumProduct[]>;

const levels: MembershipLevel[] = ['normal', 'silver', 'gold', 'platinum', 'diamond'];

// Level-specific unique products organized by real-world categories
// Categories: Smartphones & Accessories, Consumer Electronics, Footwear, Men's Clothing, Women's Clothing,
// Kitchen & Dining, Home Appliances, Sports & Fitness, Toys & Kids, Beauty & Personal Care,
// Bags & Luggage, Jewelry & Watches, Home & Garden, Pet Supplies, Books & Office, Tools & Hardware,
// Baby Clothing, Health & Medical, Gifts & Crafts, Automotive, Furniture, Lights & Lighting

const normalProducts: { name: string; price: number; desc: string; img: string }[] = [
  // Smartphones & Accessories
  { name: 'Phone Silicone Case', price: 25, desc: 'Shockproof silicone phone case, multiple colors.', img: 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=400&h=400&fit=crop' },
  { name: 'USB-C Charging Cable', price: 22, desc: 'Braided nylon USB-C fast charging cable 2m.', img: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=400&h=400&fit=crop' },
  // Consumer Electronics
  { name: 'Wireless Mouse', price: 30, desc: 'Ergonomic wireless optical mouse with USB receiver.', img: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=400&h=400&fit=crop' },
  { name: 'LED Desk Lamp', price: 35, desc: 'Adjustable brightness LED desk lamp with USB port.', img: 'https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=400&h=400&fit=crop' },
  // Footwear
  { name: 'Canvas Sneakers', price: 38, desc: 'Classic canvas lace-up sneakers, unisex.', img: 'https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?w=400&h=400&fit=crop' },
  { name: 'Rubber Flip Flops', price: 24, desc: 'Comfortable rubber flip flops for beach and casual wear.', img: 'https://images.unsplash.com/photo-1603487742131-4160ec999306?w=400&h=400&fit=crop' },
  // Men's Clothing
  { name: 'Cotton Polo Shirt', price: 32, desc: 'Classic fit cotton polo shirt in solid colors.', img: 'https://images.unsplash.com/photo-1625910513413-5fc42fa37e53?w=400&h=400&fit=crop' },
  { name: 'Denim Jeans Straight', price: 42, desc: 'Straight fit blue denim jeans, all sizes.', img: 'https://images.unsplash.com/photo-1542272604-787c3835535d?w=400&h=400&fit=crop' },
  // Women's Clothing
  { name: 'Floral Summer Dress', price: 36, desc: 'Lightweight floral print summer midi dress.', img: 'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=400&h=400&fit=crop' },
  { name: 'Knit Cardigan', price: 38, desc: 'Soft knit button-front cardigan sweater.', img: 'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?w=400&h=400&fit=crop' },
  // Kitchen & Dining
  { name: 'Ceramic Coffee Mug Set', price: 28, desc: 'Set of 4 handcrafted ceramic coffee mugs.', img: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=400&h=400&fit=crop' },
  { name: 'Bamboo Cutting Board', price: 26, desc: 'Premium bamboo cutting board with juice groove.', img: 'https://images.unsplash.com/photo-1594226801341-41427b4e5c22?w=400&h=400&fit=crop' },
  { name: 'Stainless Steel Thermos', price: 30, desc: 'Double-wall insulated thermos flask 500ml.', img: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=400&h=400&fit=crop' },
  // Home Appliances
  { name: 'Electric Kettle 1.7L', price: 35, desc: 'Rapid boil stainless steel electric kettle.', img: 'https://images.unsplash.com/photo-1585687433141-4c1d1e3e5c69?w=400&h=400&fit=crop' },
  { name: 'Handheld Vacuum', price: 45, desc: 'Cordless handheld vacuum cleaner for car and home.', img: 'https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=400&h=400&fit=crop' },
  // Sports & Fitness
  { name: 'Yoga Mat 6mm', price: 28, desc: 'Non-slip TPE yoga mat with carrying strap.', img: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400&h=400&fit=crop' },
  { name: 'Jump Rope Digital', price: 25, desc: 'Digital counter skipping rope, adjustable length.', img: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=400&h=400&fit=crop' },
  { name: 'Resistance Bands Set', price: 28, desc: 'Set of 5 latex resistance bands with handles.', img: 'https://images.unsplash.com/photo-1598289431512-b97b0917affc?w=400&h=400&fit=crop' },
  // Toys & Kids
  { name: 'Building Blocks 200pc', price: 34, desc: 'Colorful building blocks set for ages 3+.', img: 'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=400&h=400&fit=crop' },
  { name: 'Plush Teddy Bear', price: 28, desc: 'Soft 12-inch plush teddy bear, hypoallergenic.', img: 'https://images.unsplash.com/photo-1559715541-5daf8a0296d0?w=400&h=400&fit=crop' },
  // Beauty & Personal Care
  { name: 'Facial Moisturizer', price: 30, desc: 'Daily hydrating facial moisturizer 100ml.', img: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=400&h=400&fit=crop' },
  { name: 'Hair Brush Set', price: 24, desc: 'Detangling hair brush set with wide and fine combs.', img: 'https://images.unsplash.com/photo-1522338242992-e1a54571a9ee?w=400&h=400&fit=crop' },
  // Pet Supplies
  { name: 'Dog Chew Toy', price: 22, desc: 'Durable rubber chew toy for small to medium dogs.', img: 'https://images.unsplash.com/photo-1535930749574-1399327ce78f?w=400&h=400&fit=crop' },
  // Books & Office
  { name: 'Spiral Notebook A5', price: 20, desc: '200-page lined spiral notebook, hardcover.', img: 'https://images.unsplash.com/photo-1531346878377-a5be20888e57?w=400&h=400&fit=crop' },
  { name: 'Ballpoint Pen Set', price: 24, desc: 'Pack of 12 smooth-writing ballpoint pens.', img: 'https://images.unsplash.com/photo-1585336261022-680e295ce3fe?w=400&h=400&fit=crop' },
  // Gifts & Crafts
  { name: 'Scented Candle Trio', price: 32, desc: 'Set of 3 soy wax candles: vanilla, lavender, cedar.', img: 'https://images.unsplash.com/photo-1602607753832-2a04e93591ea?w=400&h=400&fit=crop' },
  // Baby Clothing
  { name: 'Baby Cotton Onesie', price: 26, desc: 'Soft organic cotton baby onesie, 0-12 months.', img: 'https://images.unsplash.com/photo-1522771739-7c2e131a27f1?w=400&h=400&fit=crop' },
  // Health & Medical
  { name: 'Digital Thermometer', price: 24, desc: 'Fast-read digital forehead thermometer.', img: 'https://images.unsplash.com/photo-1584738766473-61c083514bf4?w=400&h=400&fit=crop' },
  // Automotive
  { name: 'Car Phone Mount', price: 26, desc: 'Universal dashboard phone mount with 360° rotation.', img: 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?w=400&h=400&fit=crop' },
  // Home & Garden
  { name: 'Indoor Plant Pot', price: 30, desc: 'Ceramic indoor plant pot with drainage saucer.', img: 'https://images.unsplash.com/photo-1459411552884-841db9b3cc2a?w=400&h=400&fit=crop' },
  { name: 'Garden Gloves Pair', price: 22, desc: 'Thorn-proof gardening gloves with grip coating.', img: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop' },
];

const silverProducts: { name: string; price: number; desc: string; img: string }[] = [
  // Consumer Electronics
  { name: 'Bluetooth Speaker', price: 48, desc: 'Waterproof portable speaker with 360° sound, 12hr battery.', img: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400&h=400&fit=crop' },
  { name: 'Wireless Earbuds', price: 55, desc: 'Bluetooth 5.3 earbuds with ANC and 30hr case battery.', img: 'https://images.unsplash.com/photo-1590658268037-6bf12f032f55?w=400&h=400&fit=crop' },
  { name: 'Webcam HD 1080p', price: 42, desc: 'Full HD webcam with auto-focus and built-in mic.', img: 'https://images.unsplash.com/photo-1587826080692-f439cd0b70da?w=400&h=400&fit=crop' },
  { name: 'Mechanical Keyboard', price: 56, desc: 'Hot-swappable mechanical keyboard with RGB backlight.', img: 'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?w=400&h=400&fit=crop' },
  // Smartphones & Accessories
  { name: 'Portable Power Bank', price: 40, desc: '20000mAh power bank with dual USB-C fast charging.', img: 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=400&h=400&fit=crop' },
  { name: 'Tablet Stand Adjustable', price: 38, desc: 'Aluminum adjustable stand for tablets and phones.', img: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=400&h=400&fit=crop' },
  // Footwear
  { name: 'Running Sneakers', price: 58, desc: 'Lightweight breathable mesh running shoes.', img: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400&h=400&fit=crop' },
  { name: 'Hiking Boots', price: 55, desc: 'Waterproof leather hiking boots with ankle support.', img: 'https://images.unsplash.com/photo-1520219306100-ec4afeeefe58?w=400&h=400&fit=crop' },
  // Men's Clothing
  { name: 'Denim Jacket', price: 52, desc: 'Vintage wash denim jacket with brass buttons.', img: 'https://images.unsplash.com/photo-1576995853123-5a10305d93c0?w=400&h=400&fit=crop' },
  // Women's Clothing
  { name: 'Silk Scarf', price: 40, desc: 'Hand-printed 100% silk scarf, floral pattern.', img: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=400&h=400&fit=crop' },
  // Kitchen & Dining
  { name: 'Air Fryer 5L', price: 55, desc: 'Digital air fryer with 8 preset cooking modes.', img: 'https://images.unsplash.com/photo-1648398677511-57bc4a259505?w=400&h=400&fit=crop' },
  { name: 'Blender Pro 1.5L', price: 45, desc: 'High-speed blender with 6 stainless steel blades.', img: 'https://images.unsplash.com/photo-1570222094114-d054a817e56b?w=400&h=400&fit=crop' },
  { name: 'Cookware Set 10pc', price: 58, desc: 'Non-stick ceramic cookware set with glass lids.', img: 'https://images.unsplash.com/photo-1585155770913-5f0b3a5a0b1e?w=400&h=400&fit=crop' },
  // Home Appliances
  { name: 'Robot Vacuum', price: 62, desc: 'Smart robot vacuum with app control and room mapping.', img: 'https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=400&h=400&fit=crop' },
  { name: 'Stand Mixer 5L', price: 60, desc: 'Professional stand mixer with stainless steel bowl.', img: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=400&h=400&fit=crop' },
  // Sports & Fitness
  { name: 'Fitness Tracker Watch', price: 48, desc: 'Smart fitness band with heart rate and sleep tracking.', img: 'https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?w=400&h=400&fit=crop' },
  { name: 'Foam Roller', price: 35, desc: 'High-density EVA foam roller for muscle recovery.', img: 'https://images.unsplash.com/photo-1599058917212-d750089bc07e?w=400&h=400&fit=crop' },
  { name: 'Camping Sleeping Bag', price: 40, desc: 'Lightweight sleeping bag rated to 0°C.', img: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=400&h=400&fit=crop' },
  // Toys & Kids
  { name: 'RC Off-Road Car', price: 42, desc: 'High-speed remote control off-road vehicle.', img: 'https://images.unsplash.com/photo-1581235720704-06d3acfcb36f?w=400&h=400&fit=crop' },
  { name: 'Kids Bicycle 16"', price: 60, desc: '16-inch kids bike with training wheels and bell.', img: 'https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?w=400&h=400&fit=crop' },
  { name: 'Wooden Dollhouse', price: 45, desc: 'Wooden dollhouse with furniture and 4 rooms.', img: 'https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=400&h=400&fit=crop' },
  // Bags & Luggage
  { name: 'Travel Backpack 40L', price: 50, desc: 'Water-resistant 40L backpack with laptop sleeve.', img: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400&h=400&fit=crop' },
  { name: 'Leather Crossbody Bag', price: 58, desc: 'Genuine leather crossbody handbag with gold hardware.', img: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=400&h=400&fit=crop' },
  // Jewelry & Watches
  { name: 'Sunglasses UV400', price: 42, desc: 'Polarized UV400 sunglasses, unisex aviator style.', img: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=400&h=400&fit=crop' },
  // Beauty & Personal Care
  { name: 'Electric Toothbrush', price: 40, desc: 'Sonic electric toothbrush with 4 replacement heads.', img: 'https://images.unsplash.com/photo-1559650656-5d1d361ad10e?w=400&h=400&fit=crop' },
  { name: 'Massage Gun', price: 58, desc: 'Percussion massage gun with 6 attachments.', img: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?w=400&h=400&fit=crop' },
  // Baby & Kids Clothing
  { name: 'Baby Monitor WiFi', price: 52, desc: 'WiFi baby monitor with night vision and two-way audio.', img: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=400&h=400&fit=crop' },
  // Smart Home
  { name: 'Smart LED Bulbs 4pk', price: 38, desc: 'WiFi smart LED bulbs, color changing, voice control.', img: 'https://images.unsplash.com/photo-1558171813-01a8c8b4590e?w=400&h=400&fit=crop' },
  // Lights & Lighting
  { name: 'LED Strip Lights 5m', price: 40, desc: 'RGB LED strip lights with remote and app control.', img: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=400&h=400&fit=crop' },
  // Home & Garden
  { name: 'Air Purifier HEPA', price: 60, desc: 'HEPA air purifier for rooms up to 50sqm.', img: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop' },
  // Tools & Hardware
  { name: 'Cordless Drill Set', price: 55, desc: '20V cordless drill with 30-piece bit set.', img: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=400&h=400&fit=crop' },
  // Pet Supplies
  { name: 'Automatic Pet Feeder', price: 48, desc: 'Programmable automatic pet feeder with timer.', img: 'https://images.unsplash.com/photo-1601758228041-f3b2795255f1?w=400&h=400&fit=crop' },
  // Automotive
  { name: 'Dash Cam 4K', price: 55, desc: '4K dash camera with night vision and GPS logging.', img: 'https://images.unsplash.com/photo-1505740106531-4243f3831c78?w=400&h=400&fit=crop' },
  // Furniture
  { name: 'Ergonomic Office Chair', price: 62, desc: 'Mesh-back ergonomic office chair with lumbar support.', img: 'https://images.unsplash.com/photo-1592078615290-033ee584e267?w=400&h=400&fit=crop' },
  // Espresso & Coffee
  { name: 'Espresso Machine', price: 58, desc: 'Semi-automatic espresso machine with milk frother.', img: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400&h=400&fit=crop' },
];

const goldProducts: { name: string; price: number; desc: string; img: string }[] = [
  // Consumer Electronics
  { name: 'Smart TV 55" 4K', price: 75, desc: '55-inch 4K UHD smart TV with HDR and streaming.', img: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=400&h=400&fit=crop' },
  { name: 'Laptop Ultrabook 14"', price: 82, desc: '14-inch ultrabook with 16GB RAM and 512GB SSD.', img: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=400&h=400&fit=crop' },
  { name: 'Gaming Console', price: 70, desc: 'Next-gen gaming console with wireless controller.', img: 'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?w=400&h=400&fit=crop' },
  { name: 'VR Headset Standalone', price: 72, desc: 'Standalone VR headset with hand tracking.', img: 'https://images.unsplash.com/photo-1622979135225-d2ba269cf1ac?w=400&h=400&fit=crop' },
  { name: 'Noise Cancel Headphones', price: 60, desc: 'Over-ear wireless headphones with ANC, 40hr battery.', img: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400&h=400&fit=crop' },
  // Cameras & Drones
  { name: 'DSLR Camera Kit', price: 68, desc: 'Entry-level DSLR with 18-55mm lens kit.', img: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=400&h=400&fit=crop' },
  { name: 'Mirrorless Camera', price: 85, desc: 'Full-frame mirrorless camera body with 4K video.', img: 'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=400&h=400&fit=crop' },
  { name: 'Camera Drone 4K', price: 78, desc: '4K drone with 30min flight time and GPS return.', img: 'https://images.unsplash.com/photo-1473968512647-3e447244af8f?w=400&h=400&fit=crop' },
  // Footwear
  { name: 'Designer Sneakers Ltd', price: 72, desc: 'Limited edition designer sneakers, genuine leather.', img: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?w=400&h=400&fit=crop' },
  // Jewelry & Watches
  { name: 'Swiss Automatic Watch', price: 80, desc: 'Swiss movement automatic watch with sapphire crystal.', img: 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=400&h=400&fit=crop' },
  // Kitchen & Dining
  { name: 'Smart Oven WiFi', price: 68, desc: 'Smart convection oven with app control and recipes.', img: 'https://images.unsplash.com/photo-1509281373149-e957c6296406?w=400&h=400&fit=crop' },
  { name: 'Coffee Machine Pro', price: 75, desc: 'Bean-to-cup automatic coffee machine with grinder.', img: 'https://images.unsplash.com/photo-1530549387789-4c1017266635?w=400&h=400&fit=crop' },
  { name: 'Wine Cooler 24-Bottle', price: 62, desc: 'Dual zone wine refrigerator with glass door.', img: 'https://images.unsplash.com/photo-1474722883778-792e7990302f?w=400&h=400&fit=crop' },
  // Home Appliances
  { name: 'Smart Refrigerator', price: 88, desc: 'Smart fridge with touchscreen display and WiFi.', img: 'https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?w=400&h=400&fit=crop' },
  { name: 'Washing Machine 8kg', price: 72, desc: 'Front-load washing machine with steam clean.', img: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?w=400&h=400&fit=crop' },
  // Sports & Fitness
  { name: 'Home Gym Bench', price: 65, desc: 'Adjustable weight bench with squat rack.', img: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=400&h=400&fit=crop' },
  { name: 'Treadmill Folding', price: 80, desc: 'Folding treadmill with incline and Bluetooth.', img: 'https://images.unsplash.com/photo-1576678927484-cc907957088c?w=400&h=400&fit=crop' },
  { name: 'Electric Scooter', price: 72, desc: 'Foldable electric scooter with 30km range.', img: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=400&h=400&fit=crop' },
  { name: 'Electric Skateboard', price: 55, desc: 'Motorized skateboard with 20km range and remote.', img: 'https://images.unsplash.com/photo-1547447134-cd3f5c716030?w=400&h=400&fit=crop' },
  // Smart Home
  { name: 'Home Security 4-Cam', price: 70, desc: '4-camera wireless security system with NVR.', img: 'https://images.unsplash.com/photo-1558002038-1055907df827?w=400&h=400&fit=crop' },
  { name: 'Smart Doorbell 2K', price: 60, desc: 'Video doorbell with 2K resolution and night vision.', img: 'https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=400&h=400&fit=crop' },
  // Musical Instruments
  { name: 'Electric Guitar Bundle', price: 75, desc: 'Solid body electric guitar with amplifier.', img: 'https://images.unsplash.com/photo-1550291652-6ea9114a47b1?w=400&h=400&fit=crop' },
  { name: 'Digital Piano 88-Key', price: 82, desc: '88-key weighted digital piano with stand and pedals.', img: 'https://images.unsplash.com/photo-1520523839897-bd0b52f945a0?w=400&h=400&fit=crop' },
  // Bags & Luggage
  { name: 'Luxury Luggage Set 3pc', price: 72, desc: '3-piece hardshell luggage set with TSA locks.', img: 'https://images.unsplash.com/photo-1565026057447-bc90a3dceb87?w=400&h=400&fit=crop' },
  // Home & Garden
  { name: 'Camping Tent 4-Person', price: 60, desc: '4-person waterproof dome tent with rain fly.', img: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=400&h=400&fit=crop' },
  { name: 'Portable Power Station', price: 82, desc: '1000Wh portable power station with solar input.', img: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400&h=400&fit=crop' },
  // Furniture
  { name: 'Standing Desk Motorized', price: 70, desc: 'Motorized sit-stand desk with memory presets.', img: 'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=400&h=400&fit=crop' },
  // Cycling
  { name: 'Mountain Bike 27.5"', price: 78, desc: '27.5-inch aluminum mountain bike with disc brakes.', img: 'https://images.unsplash.com/photo-1571068316344-75bc76f77890?w=400&h=400&fit=crop' },
  // Desktop & Gaming
  { name: 'Desktop Gaming PC', price: 85, desc: 'Gaming PC with RTX graphics card and 32GB RAM.', img: 'https://images.unsplash.com/photo-1587831990711-23ca6441447b?w=400&h=400&fit=crop' },
  // Soundbar
  { name: 'Soundbar Dolby Atmos', price: 65, desc: 'Dolby Atmos soundbar with wireless subwoofer.', img: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?w=400&h=400&fit=crop' },
  // Tablets
  { name: 'Tablet Pro 12.9"', price: 82, desc: '12.9-inch tablet with M-series chip and stylus support.', img: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=400&h=400&fit=crop' },
  // Projectors
  { name: 'Projector 4K Home', price: 85, desc: 'Native 4K home projector with 3000 lumens.', img: 'https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=400&h=400&fit=crop' },
  // Rowing
  { name: 'Rowing Machine Water', price: 88, desc: 'Water resistance rowing machine with digital monitor.', img: 'https://images.unsplash.com/photo-1503602642458-232111445657?w=400&h=400&fit=crop' },
  // Air Conditioning
  { name: 'Portable AC 12000BTU', price: 75, desc: '12000 BTU portable air conditioner with dehumidifier.', img: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop' },
  // Printers
  { name: 'Color Laser Printer', price: 62, desc: 'All-in-one color laser printer with WiFi duplex.', img: 'https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=400&h=400&fit=crop' },
  // Outdoor
  { name: 'Kayak Recreational', price: 78, desc: 'Sit-on-top recreational kayak with paddle included.', img: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=400&h=400&fit=crop' },
  // Pellet Grill
  { name: 'Smart Pellet Grill', price: 75, desc: 'WiFi pellet grill with temperature control app.', img: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=400&h=400&fit=crop' },
  // E-Reader
  { name: 'E-Reader 10"', price: 58, desc: '10-inch e-reader with warm light and 64GB storage.', img: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400&h=400&fit=crop' },
  // Robot Mop
  { name: 'Robot Mop Self-Clean', price: 65, desc: 'Self-cleaning robot mop with auto docking station.', img: 'https://images.unsplash.com/photo-1567538096621-38d2284b23ff?w=400&h=400&fit=crop' },
  // Massage Chair
  { name: 'Massage Chair Full', price: 85, desc: 'Full body massage chair with heat therapy.', img: 'https://images.unsplash.com/photo-1540518614846-7eded433c457?w=400&h=400&fit=crop' },
];

const platinumProducts: { name: string; price: number; desc: string; img: string }[] = [
  // Consumer Electronics
  { name: 'MacBook Pro 16"', price: 75, desc: 'MacBook Pro with M-series chip and 32GB RAM.', img: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=400&h=400&fit=crop' },
  { name: 'Gaming PC RTX 4080', price: 82, desc: 'Custom gaming PC with RTX 4080 and 64GB RAM.', img: 'https://images.unsplash.com/photo-1558171813-01a8c8b4590e?w=400&h=400&fit=crop' },
  { name: 'Home Theater 7.2.4', price: 68, desc: '7.2.4 Dolby Atmos home theater surround system.', img: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=400&h=400&fit=crop' },
  { name: 'Professional Cinema Drone', price: 78, desc: 'Cinema-grade drone with 6K camera, 45min flight.', img: 'https://images.unsplash.com/photo-1473968512647-3e447244af8f?w=400&h=400&fit=crop' },
  { name: 'Pro Camera 50mm f/1.2', price: 72, desc: 'Pro mirrorless camera body with 50mm f/1.2 lens.', img: 'https://images.unsplash.com/photo-1564466809058-bf4114d55352?w=400&h=400&fit=crop' },
  // Bags & Luxury Fashion
  { name: 'Louis Vuitton Neverfull', price: 80, desc: 'Authentic Louis Vuitton Neverfull handbag.', img: 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?w=400&h=400&fit=crop' },
  { name: 'Designer Sofa Italian', price: 82, desc: 'Italian leather 3-seater modern designer sofa.', img: 'https://images.unsplash.com/photo-1526045478516-99145907023c?w=400&h=400&fit=crop' },
  // Jewelry & Watches
  { name: 'Rolex Datejust 41mm', price: 85, desc: 'Pre-owned Rolex Datejust 41mm automatic watch.', img: 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=400&h=400&fit=crop' },
  { name: 'Diamond Pendant 1ct', price: 72, desc: '1-carat diamond solitaire pendant necklace.', img: 'https://images.unsplash.com/photo-1515562141589-67f0d569b6c6?w=400&h=400&fit=crop' },
  { name: 'Solid Gold Bracelet', price: 78, desc: '14K solid gold chain bracelet, 20 grams.', img: 'https://images.unsplash.com/photo-1611591437281-460bfbe1220a?w=400&h=400&fit=crop' },
  { name: 'Sapphire Earrings', price: 68, desc: 'Natural sapphire and diamond drop earrings.', img: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=400&h=400&fit=crop' },
  { name: 'Platinum Ring Diamond', price: 82, desc: 'Platinum band ring with diamond accent stones.', img: 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=400&h=400&fit=crop' },
  // Sports & Cycling
  { name: 'Electric Mountain Bike', price: 75, desc: 'Full-suspension electric mountain bike 500W.', img: 'https://images.unsplash.com/photo-1571068316344-75bc76f77890?w=400&h=400&fit=crop' },
  { name: 'Carbon Fiber Road Bike', price: 80, desc: 'Full carbon road bike with Shimano groupset.', img: 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=400&h=400&fit=crop' },
  { name: 'Peloton Bike+', price: 72, desc: 'Peloton Bike+ with rotating screen and weights.', img: 'https://images.unsplash.com/photo-1576678927484-cc907957088c?w=400&h=400&fit=crop' },
  { name: 'Golf Club Set Pro', price: 65, desc: 'Professional 14-piece golf club set with bag.', img: 'https://images.unsplash.com/photo-1535131749006-b7f58c99034b?w=400&h=400&fit=crop' },
  { name: 'Ski Equipment Full Set', price: 68, desc: 'Premium skis, boots, bindings, poles bundle.', img: 'https://images.unsplash.com/photo-1551698618-1dfe5d97d256?w=400&h=400&fit=crop' },
  // Smart Home
  { name: 'Smart Home Bundle', price: 58, desc: 'Complete smart home: lights, locks, cameras, hub.', img: 'https://images.unsplash.com/photo-1558002038-1055907df827?w=400&h=400&fit=crop' },
  // Furniture
  { name: 'Luxury King Mattress', price: 68, desc: 'Organic latex king mattress with cooling gel.', img: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=400&h=400&fit=crop' },
  { name: 'Pool Table 8ft Slate', price: 80, desc: '8-foot slate pool table with full accessories.', img: 'https://images.unsplash.com/photo-1534397860164-120c97f4db0b?w=400&h=400&fit=crop' },
  { name: 'Power Recliner Leather', price: 68, desc: 'Power recliner with massage and heat function.', img: 'https://images.unsplash.com/photo-1506439773649-6e0eb8cfb237?w=400&h=400&fit=crop' },
  { name: 'Crystal Chandelier', price: 72, desc: 'Swarovski crystal chandelier with 24 lights.', img: 'https://images.unsplash.com/photo-1543198126-a8ad8e47fb22?w=400&h=400&fit=crop' },
  // Home & Garden
  { name: 'Hot Tub 6-Person', price: 85, desc: 'Portable hot tub for 6 with jet massage system.', img: 'https://images.unsplash.com/photo-1584738766473-61c083514bf4?w=400&h=400&fit=crop' },
  { name: 'Outdoor Kitchen Island', price: 82, desc: 'Stainless steel outdoor kitchen with built-in grill.', img: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=400&h=400&fit=crop' },
  { name: 'Home Sauna 2-Person', price: 75, desc: '2-person infrared home sauna cabin.', img: 'https://images.unsplash.com/photo-1540518614846-7eded433c457?w=400&h=400&fit=crop' },
  { name: 'Teak Outdoor Dining Set', price: 80, desc: 'Teak wood outdoor dining table with 8 chairs.', img: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=400&h=400&fit=crop' },
  // Musical Instruments
  { name: 'Grand Piano Digital', price: 85, desc: 'Digital grand piano with 256-note polyphony.', img: 'https://images.unsplash.com/photo-1520523839897-bd0b52f945a0?w=400&h=400&fit=crop' },
  // Home Improvement
  { name: 'Electric Fireplace Built-in', price: 62, desc: 'Built-in electric fireplace with realistic flames.', img: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?w=400&h=400&fit=crop' },
  { name: 'Motorized Smart Blinds', price: 65, desc: 'Whole-home motorized smart blinds package.', img: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=400&h=400&fit=crop' },
  // Kitchen
  { name: 'Espresso Bar Commercial', price: 75, desc: 'Commercial-grade espresso machine with grinder.', img: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400&h=400&fit=crop' },
  { name: 'Premium Cookware 20pc', price: 58, desc: '20-piece copper-core premium cookware set.', img: 'https://images.unsplash.com/photo-1585155770913-5f0b3a5a0b1e?w=400&h=400&fit=crop' },
  // Home Gym
  { name: 'Home Gym Complete', price: 82, desc: 'Full home gym: power rack, bench, weights, cables.', img: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=400&h=400&fit=crop' },
  // Smart Mirror
  { name: 'Smart Fitness Mirror', price: 58, desc: 'Interactive smart mirror with live fitness classes.', img: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?w=400&h=400&fit=crop' },
  // Luxury Bedding
  { name: 'Egyptian Cotton Bedding', price: 55, desc: 'Egyptian cotton 1000TC bedding ensemble king.', img: 'https://images.unsplash.com/photo-1616627547584-bf28cee262db?w=400&h=400&fit=crop' },
  // Persian Rug
  { name: 'Persian Silk Rug 8x10', price: 68, desc: 'Hand-knotted Persian silk rug, 8x10 feet.', img: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=400&h=400&fit=crop' },
  // Wine
  { name: 'Wine Collection 12-Bottle', price: 65, desc: '12-bottle curated premium wine collection.', img: 'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=400&h=400&fit=crop' },
  // Art
  { name: 'Art Print Collection', price: 55, desc: 'Framed limited-edition art prints, set of 5.', img: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?w=400&h=400&fit=crop' },
  // Luxury Watch Box
  { name: 'Watch Winder Display', price: 55, desc: '12-slot luxury watch display case with winder.', img: 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=400&h=400&fit=crop' },
  // Arcade
  { name: 'Arcade Cabinet 1000+', price: 82, desc: 'Full-size arcade cabinet with 1000+ classic games.', img: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=400&h=400&fit=crop' },
  // Smart Garden
  { name: 'Smart Indoor Garden', price: 52, desc: 'Automated indoor garden with LED grow lights.', img: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop' },
  // Pen Collection
  { name: 'Luxury Pen Set', price: 55, desc: 'Premium pen set with leather display case.', img: 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=400&h=400&fit=crop' },
  // Telescope
  { name: 'Telescope Computerized', price: 62, desc: 'Advanced computerized 10-inch reflector telescope.', img: 'https://images.unsplash.com/photo-1532972497782-9816321d2e42?w=400&h=400&fit=crop' },
  // Surfboard
  { name: 'Custom Surfboard', price: 60, desc: 'Custom-shaped performance surfboard with fins.', img: 'https://images.unsplash.com/photo-1502680390548-bdbac40a3abe?w=400&h=400&fit=crop' },
  // Smoker
  { name: 'Digital Electric Smoker', price: 52, desc: 'Digital electric smoker with Bluetooth control.', img: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=400&h=400&fit=crop' },
  // Home Office
  { name: 'Executive Office Suite', price: 82, desc: 'Executive desk, chair, and bookshelf set.', img: 'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=400&h=400&fit=crop' },
  // Vintage
  { name: 'Vinyl Record Collection', price: 52, desc: '50 rare vinyl records with premium turntable.', img: 'https://images.unsplash.com/photo-1539375665275-f9de415ef9ac?w=400&h=400&fit=crop' },
  // Home Bar
  { name: 'Home Bar Cabinet', price: 75, desc: 'Complete home bar with cabinet and glassware.', img: 'https://images.unsplash.com/photo-1572116469696-31de0f17cc34?w=400&h=400&fit=crop' },
  // Pearl Necklace
  { name: 'South Sea Pearl Necklace', price: 65, desc: 'AAA-grade South Sea pearl necklace strand.', img: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=400&h=400&fit=crop' },
  // Home Elevator
  { name: 'Residential Elevator', price: 82, desc: 'Residential 2-floor pneumatic vacuum elevator.', img: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=400&h=400&fit=crop' },
  // Glamping
  { name: 'Glamping Bell Tent', price: 78, desc: 'Canvas bell tent with furniture for luxury camping.', img: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=400&h=400&fit=crop' },
];

const diamondProducts: { name: string; price: number; desc: string; img: string }[] = [
  // Luxury Experiences
  { name: 'Private Jet Charter', price: 75, desc: 'One-way private jet charter domestic flight.', img: 'https://images.unsplash.com/photo-1540962351504-03099e0a754b?w=400&h=400&fit=crop' },
  { name: 'Luxury Penthouse 3-Night', price: 68, desc: 'Luxury penthouse suite 3-night stay downtown.', img: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=400&h=400&fit=crop' },
  { name: 'Yacht Day Rental', price: 78, desc: 'Full-day luxury yacht rental with crew and catering.', img: 'https://images.unsplash.com/photo-1567899378494-47b22a2ae96a?w=400&h=400&fit=crop' },
  { name: 'Maldives 7-Night Villa', price: 75, desc: '7-night overwater villa Maldives all-inclusive.', img: 'https://images.unsplash.com/photo-1514282401047-d79a71a590e8?w=400&h=400&fit=crop' },
  { name: 'African Safari 5-Day', price: 70, desc: '5-day luxury African safari for two, all-inclusive.', img: 'https://images.unsplash.com/photo-1516426122078-c23e76319801?w=400&h=400&fit=crop' },
  { name: 'Luxury Cruise 10-Night', price: 72, desc: 'Balcony suite on luxury cruise ship, 10 nights.', img: 'https://images.unsplash.com/photo-1548574505-5e239809ee19?w=400&h=400&fit=crop' },
  { name: 'Helicopter City Tour', price: 55, desc: 'Private helicopter city tour for 4 people.', img: 'https://images.unsplash.com/photo-1534397860164-120c97f4db0b?w=400&h=400&fit=crop' },
  { name: 'Spa Retreat 7-Day', price: 62, desc: '7-day luxury spa retreat for two persons.', img: 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=400&h=400&fit=crop' },
  // Luxury Bags & Fashion
  { name: 'Hermes Birkin 30', price: 72, desc: 'Rare Hermes Birkin 30 handbag, leather.', img: 'https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=400&h=400&fit=crop' },
  { name: 'Chanel Classic Flap', price: 68, desc: 'Chanel classic flap bag medium caviar leather.', img: 'https://images.unsplash.com/photo-1566150905458-1bf1fc113f0d?w=400&h=400&fit=crop' },
  { name: 'Bespoke Suit Package', price: 60, desc: '3 bespoke suits from Savile Row tailor.', img: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=400&h=400&fit=crop' },
  { name: 'Haute Couture Gown', price: 65, desc: 'Custom haute couture evening gown, designer.', img: 'https://images.unsplash.com/photo-1518622358385-8ea7d0794bf6?w=400&h=400&fit=crop' },
  { name: 'Fur Coat Mink Full', price: 60, desc: 'Full-length ranch mink fur coat.', img: 'https://images.unsplash.com/photo-1539533113208-f6df8cc8b543?w=400&h=400&fit=crop' },
  { name: 'Luxury Wardrobe Makeover', price: 62, desc: 'Complete designer wardrobe makeover package.', img: 'https://images.unsplash.com/photo-1558171813-01a8c8b4590e?w=400&h=400&fit=crop' },
  // Jewelry & Watches
  { name: 'Custom Diamond Jewelry', price: 78, desc: 'Bespoke diamond and gold jewelry set.', img: 'https://images.unsplash.com/photo-1601121141461-9d6647bca1ed?w=400&h=400&fit=crop' },
  { name: 'Patek Philippe Watch', price: 80, desc: 'Patek Philippe Nautilus steel watch.', img: 'https://images.unsplash.com/photo-1587836374828-4dbafa94cf0e?w=400&h=400&fit=crop' },
  { name: 'Rolex Submariner', price: 78, desc: 'Rolex Submariner Date stainless steel.', img: 'https://images.unsplash.com/photo-1622434641406-a158123450f9?w=400&h=400&fit=crop' },
  { name: 'Cartier Love Bracelet', price: 62, desc: 'Genuine Cartier Love bracelet 18K gold.', img: 'https://images.unsplash.com/photo-1611591437281-460bfbe1220a?w=400&h=400&fit=crop' },
  { name: 'Diamond Earrings 2ct', price: 68, desc: 'VS1 2-carat diamond stud earrings pair.', img: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=400&h=400&fit=crop' },
  { name: 'Emerald Ring 3ct', price: 72, desc: '3-carat Colombian emerald and diamond ring.', img: 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=400&h=400&fit=crop' },
  { name: 'Diamond Tennis Bracelet', price: 68, desc: '5-carat diamond tennis bracelet 18K white gold.', img: 'https://images.unsplash.com/photo-1603561591411-07134e71a2a9?w=400&h=400&fit=crop' },
  { name: 'Ruby Pendant 2ct', price: 60, desc: '2-carat Burmese ruby pendant with diamonds.', img: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=400&h=400&fit=crop' },
  { name: 'Tiffany Diamond Ring', price: 75, desc: 'Tiffany & Co. 1.5ct diamond engagement ring.', img: 'https://images.unsplash.com/photo-1543294001-f7cd5d7fb516?w=400&h=400&fit=crop' },
  { name: 'Bvlgari Gold Necklace', price: 65, desc: 'Bvlgari Serpenti Viper gold necklace.', img: 'https://images.unsplash.com/photo-1515562141589-67f0d569b6c6?w=400&h=400&fit=crop' },
  { name: 'Diamond Tiara Custom', price: 78, desc: 'Custom-made diamond and platinum tiara.', img: 'https://images.unsplash.com/photo-1617038220319-276d3cfab638?w=400&h=400&fit=crop' },
  { name: 'Tanzanite Pendant', price: 60, desc: 'Rare tanzanite and diamond pendant necklace.', img: 'https://images.unsplash.com/photo-1573408301185-9146fe634ad0?w=400&h=400&fit=crop' },
  { name: 'Antique Gold Pocket Watch', price: 68, desc: '19th century gold pocket watch, fully restored.', img: 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=400&h=400&fit=crop' },
  { name: 'Opal Ring Set', price: 52, desc: 'Set of 3 Australian black opal rings.', img: 'https://images.unsplash.com/photo-1543294001-f7cd5d7fb516?w=400&h=400&fit=crop' },
  { name: 'Platinum Chronograph', price: 80, desc: 'Platinum case chronograph with tourbillon.', img: 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=400&h=400&fit=crop' },
  // Automotive
  { name: 'Tesla Reservation', price: 75, desc: 'Tesla vehicle reservation deposit.', img: 'https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=400&h=400&fit=crop' },
  { name: 'Exotic Car Rental 7-Day', price: 58, desc: 'Lamborghini rental for 7 days with insurance.', img: 'https://images.unsplash.com/photo-1544636331-e26879cd4d9b?w=400&h=400&fit=crop' },
  { name: 'Race Track Day VIP', price: 50, desc: 'Full-day supercar track experience with coaching.', img: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=400&h=400&fit=crop' },
  // Home & Renovation
  { name: 'Kitchen Renovation Full', price: 78, desc: 'Complete kitchen renovation package.', img: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?w=400&h=400&fit=crop' },
  { name: 'Home Automation Full', price: 75, desc: 'Complete smart home automation package.', img: 'https://images.unsplash.com/photo-1558002038-1055907df827?w=400&h=400&fit=crop' },
  { name: 'Wine Cellar Custom', price: 65, desc: 'Custom wine cellar with 200 bottle capacity.', img: 'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=400&h=400&fit=crop' },
  { name: 'Home Cinema Room', price: 72, desc: '120" screen, 4K projector, Dolby Atmos audio.', img: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=400&h=400&fit=crop' },
  { name: 'Smart Pool System', price: 70, desc: 'Automated pool maintenance and heating system.', img: 'https://images.unsplash.com/photo-1572331165267-854da2b10ccc?w=400&h=400&fit=crop' },
  { name: 'Landscape Design Pro', price: 65, desc: 'Professional landscape design and installation.', img: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop' },
  { name: 'Designer Furniture Set', price: 72, desc: 'Designer living room: sofa, chairs, table.', img: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&h=400&fit=crop' },
  // Wine & Spirits
  { name: 'Rare Vintage Wine 6-Set', price: 58, desc: '6-bottle rare vintage wine collection.', img: 'https://images.unsplash.com/photo-1474722883778-792e7990302f?w=400&h=400&fit=crop' },
  { name: 'Whisky Collection 6-Bottle', price: 55, desc: '6-bottle rare single malt whisky collection.', img: 'https://images.unsplash.com/photo-1527281400683-1aae777175f8?w=400&h=400&fit=crop' },
  { name: 'Luxury Perfume Set 10pc', price: 50, desc: '10-bottle niche luxury perfume collection.', img: 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=400&h=400&fit=crop' },
  // Art & Collectibles
  { name: 'Original Oil Painting', price: 65, desc: 'Original oil painting by emerging artist.', img: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?w=400&h=400&fit=crop' },
  { name: 'Bronze Sculpture Ltd', price: 55, desc: 'Limited edition bronze sculpture by known artist.', img: 'https://images.unsplash.com/photo-1561839561-b13bcfe4ab0b?w=400&h=400&fit=crop' },
  { name: 'Marble Bust Sculpture', price: 72, desc: 'Hand-carved Italian marble bust sculpture.', img: 'https://images.unsplash.com/photo-1549887534-1541e9326642?w=400&h=400&fit=crop' },
  // Musical
  { name: 'Baby Grand Piano', price: 78, desc: 'Baby grand piano Yamaha GB1K.', img: 'https://images.unsplash.com/photo-1520523839897-bd0b52f945a0?w=400&h=400&fit=crop' },
  // Gold Investment
  { name: 'Gold Bar 100g LBMA', price: 68, desc: '100g 24K gold investment bar LBMA certified.', img: 'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=400&h=400&fit=crop' },
  // Entertainment
  { name: 'VIP Concert Package', price: 60, desc: 'VIP backstage concert experience for 4.', img: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=400&h=400&fit=crop' },
  { name: 'Ski Chalet Weekend', price: 68, desc: 'Private ski chalet 4-night stay with personal chef.', img: 'https://images.unsplash.com/photo-1551698618-1dfe5d97d256?w=400&h=400&fit=crop' },
  { name: 'Coral Reef Dive Trip', price: 55, desc: 'Private dive expedition to Great Barrier Reef.', img: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=400&h=400&fit=crop' },
  { name: 'Horse Riding 10-Session', price: 52, desc: '10-session private horse riding lessons.', img: 'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?w=400&h=400&fit=crop' },
  // Concierge
  { name: 'Annual Concierge Service', price: 72, desc: 'Annual luxury concierge membership.', img: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=400&h=400&fit=crop' },
  // Handwoven
  { name: 'Kashmir Silk Rug', price: 58, desc: 'Handwoven pure silk rug from Kashmir.', img: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=400&h=400&fit=crop' },
  // Vintage Car
  { name: 'Vintage Car Restoration', price: 58, desc: 'Rare vintage car engine restoration component.', img: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=400&h=400&fit=crop' },
  // Watch Winder
  { name: 'Watch Winder Cabinet', price: 50, desc: '12-watch automatic winder display cabinet.', img: 'https://images.unsplash.com/photo-1509048191080-d2984bad6ae5?w=400&h=400&fit=crop' },
];

const levelProductSets: Record<MembershipLevel, VerifiedProduct[]> = verifiedProductCatalog;

// Adjective prefixes and suffixes to create unique product name variations
const productPrefixes = [
  '', 'Premium', 'Deluxe', 'Classic', 'Elite', 'Pro', 'Ultra', 'Eco', 'Royal', 'Signature',
  'Artisan', 'Vintage', 'Modern', 'Supreme', 'Grand', 'Compact', 'Luxe', 'Prime', 'Select', 'Essential',
];
const productSuffixes = [
  '', 'Plus', 'Edition', 'Series', 'Collection', 'Special', 'Limited', 'XL', 'Mini', 'Max',
  'V2', 'Pro', 'Lite', 'Gold', 'Platinum', 'Premium', 'Elite', 'Exec', 'Studio', 'Home',
];

// Seeded pseudo-random for deterministic shuffling
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function escapeSvgText(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const levelImageThemes: Record<MembershipLevel, { label: string; hueOffset: number }> = {
  normal: { label: 'NORMAL LEVEL', hueOffset: 12 },
  silver: { label: 'SILVER LEVEL', hueOffset: 210 },
  gold: { label: 'GOLD LEVEL', hueOffset: 42 },
  platinum: { label: 'PLATINUM LEVEL', hueOffset: 282 },
  diamond: { label: 'DIAMOND LEVEL', hueOffset: 168 },
};

function createUniqueProductImage(level: MembershipLevel, name: string, variantKey: string) {
  const seed = Array.from(`${level}-${name}-${variantKey}`).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const theme = levelImageThemes[level];
  const hueA = (seed + theme.hueOffset) % 360;
  const hueB = (hueA + 36) % 360;
  const hueC = (hueA + 180) % 360;
  const initials = escapeSvgText(
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(word => word[0]?.toUpperCase() ?? '')
      .join('') || 'NP'
  );
  const safeName = escapeSvgText(name);
  const safeVariant = escapeSvgText(variantKey.toUpperCase());
  const safeLevel = escapeSvgText(theme.label);
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="${safeName}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="hsl(${hueA} 68% 62%)" />
          <stop offset="100%" stop-color="hsl(${hueB} 72% 42%)" />
        </linearGradient>
        <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="hsla(0 0% 100% / 0.28)" />
          <stop offset="100%" stop-color="hsla(0 0% 100% / 0.08)" />
        </linearGradient>
      </defs>
      <rect width="400" height="400" rx="28" fill="url(#bg)" />
      <circle cx="322" cy="78" r="72" fill="hsla(${hueC} 90% 92% / 0.18)" />
      <circle cx="92" cy="320" r="92" fill="hsla(0 0% 100% / 0.12)" />
      <rect x="28" y="28" width="344" height="344" rx="26" fill="url(#glass)" stroke="hsla(0 0% 100% / 0.22)" />
      <text x="40" y="82" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="hsla(0 0% 100% / 0.82)">${safeLevel}</text>
      <text x="40" y="208" font-family="Arial, sans-serif" font-size="96" font-weight="700" fill="white">${initials}</text>
      <text x="40" y="262" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="white">${safeName}</text>
      <text x="40" y="300" font-family="Arial, sans-serif" font-size="18" fill="hsla(0 0% 100% / 0.82)">${safeVariant}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

// Price ranges tightened so total profit = commission% × sum(prices) ALWAYS lands in target range.
// Targets per full task set:
//   Normal:   30 × 0.50% × price → total $4–$6   → price band $28–$38   (totals: $4.20–$5.70)
//   Silver:   35 × 0.75% × price → total $10–$15 → price band $42–$54   (totals: $11.03–$14.18)
//   Gold:     40 × 1.00% × price → total $25–$30 → price band $62–$75   (totals: $24.80–$30.00)
//   Platinum: 45 × 1.25% × price → total $35–$40 → price band $62–$71   (totals: $34.88–$39.94)
//   Diamond:  50 × 1.50% × price → total $45–$50 → price band $60–$66   (totals: $45.00–$49.50)
const levelPriceRange: Record<MembershipLevel, { min: number; max: number }> = {
  normal: { min: 28, max: 38 },
  silver: { min: 42, max: 54 },
  gold: { min: 62, max: 75 },
  platinum: { min: 62, max: 71 },
  diamond: { min: 60, max: 66 },
};

const levelConfig: Record<MembershipLevel, { count: number; commission: number }> = {
  normal: { count: 30, commission: 0.5 },
  silver: { count: 35, commission: 0.75 },
  gold: { count: 40, commission: 1 },
  platinum: { count: 45, commission: 1.25 },
  diamond: { count: 50, commission: 1.5 },
};

function clampPrice(price: number, level: MembershipLevel): number {
  const { min, max } = levelPriceRange[level];
  return Math.max(min, Math.min(max, price));
}

function isAllowedProductImage(image: string) {
  return image.startsWith('/images/products/') || image.startsWith('data:image/');
}

// Curated product photo IDs from Unsplash — real products only, no landscapes
const productPhotoIds: string[] = [
  // Clothing & Fashion
  '1558171813-01a8c8b4590e', '1556905055-8f358a7a47b2', '1591047139829-d91aecb6caea',
  '1525507119028-ed4c629a60a3', '1434389677669-e08b4cac3105', '1489987707025-afc232f7ea0f',
  '1562157873-818bc0726f68', '1603252109303-2751441dd157', '1588850561407-ed78c334e67a',
  '1596755094514-f87e34085b2c', '1551028719-00167b16eac5', '1606107557195-0e29a4b5b4aa',
  '1620799140408-edc6dcb6d633', '1583743814966-8936f5b7be1a', '1594938298603-c8148c4dae35',
  '1578681994506-b8f463449011', '1618354691373-d851c5c3a990', '1576566588028-4147f3842f27',
  '1617952236338-06d2b2959f94', '1552374196-1ab2a1c593e8',
  // Electronics & Gadgets
  '1505740420928-5e560c06d30e', '1523275335684-37898b6baf30', '1526738549149-8e07eca6c147',
  '1546868871-af0de0ae72be', '1585771724684-38269d6639fd', '1588872657578-7efd1f1555ed',
  '1593642632559-0c6d3fc62b89', '1546054454-aa26e2b734c7', '1519389950473-47ba0277781c',
  '1550009158-9ebf69173e03', '1593359677879-a4bb92f829d1', '1601524909162-ae8725290836',
  '1511707171634-5f897ff02aa9', '1587831990711-23ca6441447b', '1592285896910-3e5a9cefe665',
  '1573739653852-4edc2b9c9403', '1589988068337-bfb2f5aca0e4', '1584697964328-b88e0e25f8fb',
  '1555375771-14b2a63968a9', '1600185365926-3a2ce3cdb9eb',
  // Kitchen & Household
  '1556909114-f6e7ad7d3136', '1585386959984-a4155224a1ad', '1585155770913-5f0b3a5a0b1e',
  '1556911220-e15b29be8c8f', '1556909172-54557c7e4fb7', '1585753254425-da2dc10abfe7',
  '1610701596061-2ecf227e85b2', '1600585154340-be6161a56a0c', '1556228720-195a672e8a03',
  '1583337130417-3346a1be7dee', '1595526114035-0d45ed16cfbf', '1567538096621-38d2284b23ff',
  '1570222094114-d054a817e56b', '1556911073-38141963c9e0', '1585585234679-f48614e62c4f',
  '1574269909862-7e1d70bb8078', '1596040033229-a9821ebd058d', '1590794056226-79ef935baafb',
  '1556909212-d5b604d0c90d', '1484154218962-a197022b5858',
  // Toys & Kids
  '1558060370-d644479cb6f7', '1596461404969-9ae70f2830c1', '1513364776144-60967b0f800f',
  '1559650656-5d1d361ad10e', '1611371805429-8b5c1b2c34ba', '1606503153255-59d8b2e4d7a0',
  '1581235720704-06d3acfcb36f', '1596568138035-e61ef19a4e5b', '1587654780540-6a4e0ce76e42',
  '1594736797933-d0501ba2fe65', '1575364289437-fb1479d52732', '1531171074112-89ac56de6e3c',
  '1596870230751-ebdaef1b6e23', '1560343090-f0409e92791a', '1532298229144-0ec0c57515c7',
  '1536154436340-a8a5b504deb4', '1564429238961-141d7c5e2de6', '1587654780256-bfa0dcb3e1e6',
  '1609152856212-10a68e5d7a32', '1515488042361-ee00e0ddd4e4',
  // Food & Beverages
  '1504674900247-0877df9cc836', '1509440159596-0249088772ff', '1549007994-cb92caebd54b',
  '1587049352846-4a222e784d38', '1599599810769-bcde2a09c19b', '1474979266404-7eaacbcd87c5',
  '1555939594-58d7cb561ad1', '1510812431401-41d2bd2722f3', '1556881286-fc6915169721',
  '1495474472287-4d71bcdd2085', '1530549387789-4c1017266635', '1572116469696-31de0f17cc34',
  '1474722883778-792e7990302f', '1509281373149-e957c6296406', '1596591868264-29b2b4e36be4',
  '1527281400683-1aae777175f8', '1602607753832-2a04e93591ea', '1567306226416-28f0efdc88ce',
  '1499636136210-6f4ee915583e', '1504754524776-8f4f37790ca0',
  // Sports & Fitness
  '1517836357463-d25dfeac3438', '1598289431512-b97b0917affc', '1599058917212-d750089bc07e',
  '1601925260368-ae2f83cf8b7f', '1576678927484-cc907957088c', '1534438327276-14e5300c3a48',
  '1503602642458-232111445657', '1535131749006-b7f58c99034b', '1551698618-1dfe5d97d256',
  '1560343776-97e7d202b0ad', '1576871337632-b9aef4c17ab9', '1553062407-98eeb64c6a62',
  '1542291026-7eec264c27ff', '1520219306100-ec4afeeefe58', '1544551763-46a013bb70d5',
  '1547447134-cd3f5c716030', '1502680390548-bdbac40a3abe', '1571068316344-75bc76f77890',
  '1560958089-b8a1929cea89', '1503376780353-7e6692767b70',
  // Bags & Accessories
  '1548036328-c9fa89d128fa', '1584917865442-de89df76afd3', '1590874103328-eac38a683ce7',
  '1563013544-824ae1b704d3', '1566150905458-1bf1fc113f0d', '1572635196237-14b3f281503f',
  '1560769629-975ec94e6a86', '1602751584552-8ba73aad10e1', '1611591437281-460bfbe1220a',
  '1605100804763-247f67b3557e', '1599643478518-a784e5dc4c8f', '1603561591411-07134e71a2a9',
  '1535632066927-ab7c9ab60908', '1543294001-f7cd5d7fb516', '1515562141589-67f0d569b6c6',
  '1583485088034-697b5bc54ccd', '1601121141461-9d6647bca1ed', '1614164185128-e4ec99c436d7',
  '1573408301185-9146fe634ad0', '1617038220319-276d3cfab638',
  // Baby & Kids Clothing
  '1522771739-7c2e131a27f1', '1515488042361-ee00e0ddd4e4', '1519689680058-2a9e1b0eca84',
  '1607453998774-d533f65dac99', '1604467707321-70d009801bf7', '1596870230751-ebdaef1b6e23',
  '1544367567-0f2fcb009e0b', '1612838320302-3b3b3b3b3b3b', '1578439231583-9eca0a7e4db6',
  '1574158622682-e40e69881006', '1602143407151-7111542de6e8', '1559715541-5daf8a0296d0',
  '1587654780540-6a4e0ce76e42', '1608043152269-423dbba4e7e1', '1609091839311-d5365f9ff1c5',
  '1596568138035-e61ef19a4e5b', '1594736797933-d0501ba2fe65', '1575364289437-fb1479d52732',
  '1564429238961-141d7c5e2de6', '1536154436340-a8a5b504deb4',
  // Luxury & Jewelry
  '1523170335258-f5ed11844a49', '1524592094714-0f0654e20314', '1587836374828-4dbafa94cf0e',
  '1622434641406-a158123450f9', '1610375461246-83df859d849d', '1549887534-1541e9326642',
  '1508685096489-7aacd43bd3b1', '1561839561-b13bcfe4ab0b', '1541643600914-78b084683601',
  '1595341888016-a392ef81b7de', '1586075010923-2dd4570fb338', '1539375665275-f9de415ef9ac',
  '1539533113208-f6df8cc8b543', '1543198126-a8ad8e47fb22', '1552422535-c45813c61732',
  '1509048191080-d2984bad6ae5', '1459749411175-04bf5292ceea', '1553284965-83fd3e82fa5a',
  '1550009158-9ebf69173e03', '1542393545-10f5cde2c810',
  // Home & Furniture
  '1555041469-a586c61ea9bc', '1526045478516-99145907023c', '1540518614846-7eded433c457',
  '1631049307264-da0ec9d70304', '1600585152220-90363fe7e115', '1616627547584-bf28cee262db',
  '1560448204-e02f11c3d0e2', '1600210492486-724fe5c67fb0', '1506439773649-6e0eb8cfb237',
  '1513694203232-719a280e022f', '1416879595882-3373a0480b5b', '1586023492125-27b2c045efd7',
  '1600210491892-03d54c0aaf87', '1600210491369-e753d0a84a1e', '1560343090-f0409e92791a',
  '1626806787461-102c1bfaaea1', '1600585154340-be6161a56a0c', '1483058712412-4245e9b90334',
  '1556909114-f6e7ad7d3136', '1585585234679-f48614e62c4f',
  // Books & Stationery
  '1544716278-ca5e3f4abd8c', '1513364776144-60967b0f800f', '1507473885765-e6ed057ab6fe',
  '1531297484001-80022131f5a1', '1486406146926-c627a92ad1ab', '1497366216548-37526070297c',
  '1498050108023-c5249f4df085', '1517694712202-14dd9538aa97', '1586075010923-2dd4570fb338',
  '1544544048-2cb37c4a9fa1', '1512820790803-83ca734da794', '1516979187457-637abb4f9353',
  '1515125520141-3e3b67bc0a88', '1519682577862-22b62b24e493', '1529473814998-077b4fec6770',
  '1543002588-bfa74002ed7e', '1476275466078-f5ba147c5f26', '1519802093-a887e30d5ced',
  '1491841573634-28140fc7ced7', '1456324504439-367cee3b3c32',
];

function uniqueProductPhoto(seed: string, level: MembershipLevel, existingImages: Set<string> = new Set()): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    hash |= 0;
  }
  const products = seededShuffle(getExpandedPool(level), Math.abs(hash));
  return products.find(item => !existingImages.has(item.img))?.img ?? products[0].img;
}

function generateExpandedPool(level: MembershipLevel): VerifiedProduct[] {
  const base = levelProductSets[level];
  const { count } = levelConfig[level];
  const pool = base.slice(0, count + 5);
  const { min, max } = levelPriceRange[level];
  if (
    base.length !== count + 15 ||
    base.some(item => item.price < min || item.price > max || !isAllowedProductImage(item.img))
  ) {
    throw new Error(`The verified ${level} catalog does not satisfy its required price range and product count.`);
  }
  if (new Set(base.map(item => item.img)).size !== base.length) {
    throw new Error(`The verified ${level} catalog contains duplicate product images.`);
  }
  return pool;
}

const expandedPoolCache: Partial<Record<MembershipLevel, VerifiedProduct[]>> = {};

function getExpandedPool(level: MembershipLevel) {
  if (!expandedPoolCache[level]) {
    expandedPoolCache[level] = generateExpandedPool(level);
  }

  return expandedPoolCache[level]!;
}

const generateProducts = (offset: number, count: number, commission: number, level: MembershipLevel, day?: number, group?: string): Product[] => {
  const pool = getExpandedPool(level);
  const products: Product[] = [];
  const selected = sampleMixedProducts(pool, count, offset);
  for (let i = 0; i < selected.length; i++) {
    const item = selected[i];
    products.push({
      id: `prod-${level}-v3-d${day || 0}-${group || 'x'}-${offset}-${i}`,
      name: item.name,
      image: item.img,
      price: item.price,
      description: item.desc,
      commission,
      assigned: 0,
      total: 0,
    });
  }
  return products;
};

const WAREHOUSE_STORAGE_KEY = 'dm_product_warehouse';

function hasDuplicateProductsWithinGroup(levelData: Record<number, DayData>) {
  for (let day = 1; day <= 5; day++) {
    for (const group of ['a', 'b'] as const) {
      const seenNames = new Set<string>();
      const seenImages = new Set<string>();
      for (const product of levelData[day]?.[group] ?? []) {
        const normalizedName = product.name.trim().toLowerCase();
        const normalizedImage = product.image.trim();
        if (seenNames.has(normalizedName) || seenImages.has(normalizedImage)) {
          return true;
        }
        seenNames.add(normalizedName);
        seenImages.add(normalizedImage);
      }
    }
  }

  return false;
}

function getGroupDuplicateError(
  levelData: Record<number, DayData>,
  day: number,
  group: 'a' | 'b',
  candidate: { id?: string; name: string; image: string },
) {
  const normalizedName = candidate.name.trim().toLowerCase();
  const normalizedImage = candidate.image.trim();

  for (const product of levelData[day]?.[group] ?? []) {
    if (candidate.id && product.id === candidate.id) continue;
    if (normalizedName && product.name.trim().toLowerCase() === normalizedName) {
      return 'A product with this name already exists in this group.';
    }
    if (normalizedImage && product.image.trim() === normalizedImage) {
      return 'A product with this image already exists in this group.';
    }
  }

  return null;
}

function getPremiumDuplicateError(
  products: PremiumProduct[],
  candidate: { id?: string; image: string; image2: string },
) {
  const candidateImages = [candidate.image.trim(), candidate.image2.trim()];
  if (!candidateImages[0] || !candidateImages[1]) return 'Both premium products need an image.';
  if (candidateImages[0] === candidateImages[1]) return 'A premium pair cannot reuse the same image.';

  for (const product of products) {
    if (candidate.id && product.id === candidate.id) continue;
    if ([product.image.trim(), product.image2.trim()].some(image => candidateImages.includes(image))) {
      return 'A premium image is already used by another pair in this tier.';
    }
  }

  return null;
}

// Shuffle array in-place using seeded random
function seededShuffle<T>(arr: T[], seed: number): T[] {
  const rng = seededRandom(seed);
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function buildWarehouseLevel(level: MembershipLevel): Record<number, DayData> {
  const { count, commission } = levelConfig[level];
  const days: Record<number, DayData> = {};

  for (let d = 1; d <= 5; d++) {
    const productsA = generateProducts(d * 1000 + levels.indexOf(level) * 100, count, commission, level, d, 'a');
    const productsB = generateProducts(d * 1000 + levels.indexOf(level) * 100 + 50, count, commission, level, d, 'b');

    days[d] = {
      a: seededShuffle(productsA, d * 137 + levels.indexOf(level) * 31),
      b: seededShuffle(productsB, d * 251 + levels.indexOf(level) * 47),
    };
  }

  if (hasDuplicateProductsWithinGroup(days)) {
    throw new Error(`The generated ${level} warehouse contains a duplicate product within a group.`);
  }

  return days;
}


// Exported so user-side can generate warehouse without localStorage
export function generateWarehouseForLevel(level: MembershipLevel): Record<number, DayData> {
  return buildWarehouseLevel(level);
}

// --- DB Persistence for warehouse edits ---
interface WarehouseEdit {
  id: string;
  level: string;
  day: number;
  grp: string;
  name: string;
  image: string;
  price: number;
  description: string;
  commission: number;
  is_deleted: boolean;
  is_added: boolean;
}

async function loadWarehouseEdits(level?: MembershipLevel): Promise<WarehouseEdit[]> {
  let query = supabase
    .from('warehouse_edits')
    .select('*');

  if (level) {
    query = query.eq('level', level);
  }

  const { data, error } = await query;
  if (error) { console.error('Failed to load warehouse edits:', error); return []; }
  return (data || []) as WarehouseEdit[];
}

async function saveWarehouseEdit(edit: WarehouseEdit) {
  const { error } = await supabase
    .from('warehouse_edits')
    .upsert({
      id: edit.id,
      level: edit.level,
      day: edit.day,
      grp: edit.grp,
      name: edit.name,
      image: edit.image,
      price: edit.price,
      description: edit.description,
      commission: edit.commission,
      is_deleted: edit.is_deleted,
      is_added: edit.is_added,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' });
  if (error) console.error('Failed to save warehouse edit:', error);
}

async function deleteWarehouseEdit(id: string) {
  const { error } = await supabase
    .from('warehouse_edits')
    .delete()
    .eq('id', id);
  if (error) console.error('Failed to delete warehouse edit:', error);
}

function applyEditsToWarehouse(base: WarehouseData, edits: WarehouseEdit[]): WarehouseData {
  const result: WarehouseData = JSON.parse(JSON.stringify(base));
  for (const edit of edits) {
    const level = edit.level as MembershipLevel;
    if (!result[level] || !result[level][edit.day]) continue;
    const grp = edit.grp as 'a' | 'b';
    if (!result[level][edit.day][grp]) continue;

    if (edit.is_added) {
      // Add product if not already there
      const exists = result[level][edit.day][grp].some(p => p.id === edit.id);
      if (!exists) {
        const { min, max } = levelPriceRange[level];
        if (edit.price < min || edit.price > max || !isAllowedProductImage(edit.image)) {
          console.error(`Skipped invalid saved warehouse product ${edit.id} for ${level}.`);
          continue;
        }
        const duplicateError = getGroupDuplicateError(result[level], edit.day, grp, edit);
        if (duplicateError) {
          console.error(`Skipped saved warehouse product ${edit.id}: ${duplicateError}`);
          continue;
        }
        result[level][edit.day][grp].push({
          id: edit.id,
          name: edit.name,
          image: edit.image,
          price: edit.price,
          description: edit.description,
          commission: edit.commission,
          assigned: 0,
          total: 0,
        });
      }
    } else if (edit.is_deleted) {
      result[level][edit.day][grp] = result[level][edit.day][grp].filter(p => p.id !== edit.id);
    } else {
      // Update existing product
      const { min, max } = levelPriceRange[level];
      if (edit.price < min || edit.price > max || !isAllowedProductImage(edit.image)) {
        console.error(`Skipped invalid saved warehouse edit ${edit.id} for ${level}.`);
        continue;
      }
      const duplicateError = getGroupDuplicateError(result[level], edit.day, grp, edit);
      if (duplicateError) {
        console.error(`Skipped saved warehouse edit ${edit.id}: ${duplicateError}`);
        continue;
      }
      result[level][edit.day][grp] = result[level][edit.day][grp].map(p =>
        p.id === edit.id
          ? { ...p, name: edit.name, image: edit.image, price: edit.price, description: edit.description, commission: edit.commission }
          : p
      );
    }
  }
  return result;
}

// Exported for user-side task submission to also apply edits
// Includes a short TTL cache to avoid redundant DB hits during rapid calls
const _warehouseLevelCache = new Map<string, { data: Record<number, DayData>; ts: number }>();
const _warehouseLevelInflight = new Map<string, Promise<Record<number, DayData>>>();
const WAREHOUSE_LEVEL_CACHE_TTL = 30_000; // 30 seconds
const WAREHOUSE_LEVEL_REFRESH_TIMEOUT = 3_000;

function setWarehouseLevelCache(level: MembershipLevel, data: Record<number, DayData>) {
  _warehouseLevelCache.set(level, { data, ts: Date.now() });
}

function buildWarehouseLevelWithEdits(
  level: MembershipLevel,
  base: Record<number, DayData>,
  edits: WarehouseEdit[],
): Record<number, DayData> {
  if (edits.length === 0) return base;

  const fullBase: WarehouseData = {
    normal: {} as any,
    silver: {} as any,
    gold: {} as any,
    platinum: {} as any,
    diamond: {} as any,
  };
  fullBase[level] = base;

  const applied = applyEditsToWarehouse(fullBase, edits);
  return applied[level];
}

function timeoutPromise<T>(ms: number, message: string): Promise<T> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(message)), ms);
  });
}

async function refreshWarehouseLevelCache(level: MembershipLevel): Promise<Record<number, DayData>> {
  const inflight = _warehouseLevelInflight.get(level);
  if (inflight) return inflight;

  const fallback = _warehouseLevelCache.get(level)?.data ?? buildWarehouseLevel(level);
  const request = Promise.race<Record<number, DayData>>([
    loadWarehouseEdits(level).then((edits) => buildWarehouseLevelWithEdits(level, buildWarehouseLevel(level), edits)),
    timeoutPromise<Record<number, DayData>>(WAREHOUSE_LEVEL_REFRESH_TIMEOUT, `Warehouse refresh timed out for ${level}`),
  ])
    .then((result) => {
      setWarehouseLevelCache(level, result);
      return result;
    })
    .catch((error) => {
      console.error(`Failed to refresh ${level} warehouse edits:`, error);
      return fallback;
    })
    .finally(() => {
      _warehouseLevelInflight.delete(level);
    });

  _warehouseLevelInflight.set(level, request);
  return request;
}

export async function generateWarehouseForLevelWithEdits(level: MembershipLevel): Promise<Record<number, DayData>> {
  const cached = _warehouseLevelCache.get(level);
  if (cached && Date.now() - cached.ts < WAREHOUSE_LEVEL_CACHE_TTL) return cached.data;

  const fallback = cached?.data ?? buildWarehouseLevel(level);
  if (!cached) {
    setWarehouseLevelCache(level, fallback);
  }

  void refreshWarehouseLevelCache(level);
  return fallback;
}

export function invalidateWarehouseLevelCache() {
  _warehouseLevelCache.clear();
}

const WAREHOUSE_VERSION_ISOLATED = 'v18-db-persistent-edits';

// In-memory warehouse cache (no localStorage — too large)
let _warehouseCache: WarehouseData | null = null;

const createWarehouse = (): WarehouseData => {
  if (_warehouseCache) return _warehouseCache;
  const data: Partial<WarehouseData> = {};
  for (const level of levels) {
    data[level] = buildWarehouseLevel(level);
  }
  _warehouseCache = data as WarehouseData;
  return _warehouseCache;
};

const premiumCommissionByLevel: Record<MembershipLevel, number> = {
  normal: 5,
  silver: 8,
  gold: 10,
  platinum: 12,
  diamond: 15,
};

const defaultPremiumProducts = Object.fromEntries(
  levels.map(level => {
    const premiumStart = levelConfig[level].count + 5;
    const products = levelProductSets[level].slice(premiumStart, premiumStart + 10);
    if (products.length !== 10) {
      throw new Error(`The verified ${level} catalog does not have ten premium products.`);
    }

    return [level, Array.from({ length: 5 }, (_, index) => {
      const first = products[index * 2];
      const second = products[index * 2 + 1];
      return {
        id: `${level}-premium-${index + 1}`,
        name: first.name,
        image: first.img,
        price: first.price,
        commission: premiumCommissionByLevel[level],
        description: `${first.name} paired with ${second.name}`,
        name2: second.name,
        image2: second.img,
        price2: second.price,
      };
    })];
  }),
) as Record<MembershipLevel, PremiumProduct[]>;

const PREMIUM_STORAGE_KEY = 'dm_premium_warehouse_v3';

function getPremiumWarehouse(): PremiumWarehouseData {
  try {
    const data = localStorage.getItem(PREMIUM_STORAGE_KEY);
    return data ? JSON.parse(data) : defaultPremiumProducts;
  } catch { return defaultPremiumProducts; }
}

function savePremiumWarehouse(data: PremiumWarehouseData) {
  localStorage.setItem(PREMIUM_STORAGE_KEY, JSON.stringify(data));
}

export function getPremiumProductsForLevel(level: MembershipLevel): PremiumProduct[] {
  return getPremiumWarehouse()[level] || [];
}

export default function ProductWarehouse() {
  const [warehouse, setWarehouseState] = useState<WarehouseData>(createWarehouse);
  // Wrapper that updates in-memory cache on every change
  const setWarehouse = (updater: WarehouseData | ((prev: WarehouseData) => WarehouseData)) => {
    setWarehouseState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      _warehouseCache = next;
      return next;
    });
  };
  const [activeLevel, setActiveLevel] = useState<MembershipLevel>('normal');
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [openGroup, setOpenGroup] = useState<'a' | 'b' | null>(null);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [editForm, setEditForm] = useState({ name: '', image: '', price: '', description: '', commission: '' });
  const [addDialog, setAddDialog] = useState(false);
  const [newProduct, setNewProduct] = useState({ name: '', image: '', price: '', description: '', commission: '0.5' });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileRef = useRef<HTMLInputElement>(null);

  // Premium products state
  const [premiumProducts, setPremiumProducts] = useState<PremiumWarehouseData>(getPremiumWarehouse);
  const [editPremium, setEditPremium] = useState<PremiumProduct | null>(null);
  const [editPremiumForm, setEditPremiumForm] = useState({ name: '', image: '', price: '', commission: '', description: '', name2: '', image2: '', price2: '' });
  const [addPremiumOpen, setAddPremiumOpen] = useState(false);
  const [newPremium, setNewPremium] = useState({ name: '', image: '', price: '', commission: '', description: '', name2: '', image2: '', price2: '' });
  const premiumFileRef = useRef<HTMLInputElement>(null);
  const premiumFile2Ref = useRef<HTMLInputElement>(null);
  const editPremiumFileRef = useRef<HTMLInputElement>(null);
  const editPremiumFile2Ref = useRef<HTMLInputElement>(null);

  // For add/edit context
  const [addDay, setAddDay] = useState(1);
  const [addGroup, setAddGroup] = useState<'a' | 'b'>('a');
  const [editsLoaded, setEditsLoaded] = useState(false);

  // Bulk upload state
  const bulkFileRef = useRef<HTMLInputElement>(null);
  const [bulkDialog, setBulkDialog] = useState(false);
  const [bulkDay, setBulkDay] = useState(1);
  const [bulkGroup, setBulkGroup] = useState<'a' | 'b'>('a');
  const [bulkItems, setBulkItems] = useState<{ name: string; image: string; selected: boolean }[]>([]);
  const [bulkPrice, setBulkPrice] = useState('30');
  const [bulkCommission, setBulkCommission] = useState('0.5');

  // Load saved edits from DB on mount
  useEffect(() => {
    loadWarehouseEdits().then(edits => {
      if (edits.length > 0) {
        setWarehouseState(prev => {
          const applied = applyEditsToWarehouse(prev, edits);
          _warehouseCache = applied;
          return applied;
        });
      }
      setEditsLoaded(true);
    });
  }, []);

  const currentProducts = openDay && openGroup ? warehouse[activeLevel][openDay][openGroup] : [];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'add' | 'edit') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      if (target === 'add') setNewProduct(p => ({ ...p, image: url }));
      else setEditForm(p => ({ ...p, image: url }));
    };
    reader.readAsDataURL(file);
  };

  const openEdit = (product: Product) => {
    setEditProduct(product);
    setEditForm({
      name: product.name,
      image: product.image,
      price: product.price.toString(),
      description: product.description,
      commission: product.commission.toString(),
    });
  };

  const handleEditSave = () => {
    if (!editProduct || !openDay || !openGroup) return;
    const price = parseFloat(editForm.price);
    const commission = parseFloat(editForm.commission);
    const { min, max } = levelPriceRange[activeLevel];
    if (isNaN(price) || price < min || price > max) {
      toast.error(`${MEMBERSHIP_LABELS[activeLevel]} product prices must be $${min}–$${max}.`);
      return;
    }
    if (isNaN(commission) || commission < 0) { toast.error('Invalid commission'); return; }
    const nextName = editForm.name.trim() || editProduct.name;
    const nextImage = editForm.image.trim() || editProduct.image;
    if (!isAllowedProductImage(nextImage)) { toast.error('Use an uploaded product image or an extracted catalog image.'); return; }
    const duplicateError = getGroupDuplicateError(
      warehouse[activeLevel],
      openDay,
      openGroup,
      { id: editProduct.id, name: nextName, image: nextImage },
    );
    if (duplicateError) { toast.error(duplicateError); return; }

    setWarehouse(prev => {
      const updated: WarehouseData = JSON.parse(JSON.stringify(prev));
      updated[activeLevel][openDay][openGroup] = updated[activeLevel][openDay][openGroup].map(p =>
        p.id === editProduct.id
          ? { ...p, name: nextName, image: nextImage, price, description: editForm.description, commission }
          : p
      );
      return updated;
    });
    // Persist edit to DB
    saveWarehouseEdit({
      id: editProduct.id,
      level: activeLevel,
      day: openDay,
      grp: openGroup,
      name: nextName,
      image: nextImage,
      price,
      description: editForm.description,
      commission,
      is_deleted: false,
      is_added: false,
    });
    toast.success('Product updated');
    setEditProduct(null);
  };

  const handleDelete = (id: string, day: number, group: 'a' | 'b') => {
    // Find the product to get its info for DB record
    const product = warehouse[activeLevel][day][group].find(p => p.id === id);
    setWarehouse(prev => {
      const updated: WarehouseData = JSON.parse(JSON.stringify(prev));
      updated[activeLevel][day][group] = updated[activeLevel][day][group].filter(p => p.id !== id);
      return updated;
    });
    // Persist deletion to DB
    saveWarehouseEdit({
      id,
      level: activeLevel,
      day,
      grp: group,
      name: product?.name || '',
      image: product?.image || '',
      price: product?.price || 0,
      description: product?.description || '',
      commission: product?.commission || 0,
      is_deleted: true,
      is_added: false,
    });
    toast.success('Product removed');
  };

  const handleAdd = () => {
    const price = parseFloat(newProduct.price);
    const commission = parseFloat(newProduct.commission);
    const { min, max } = levelPriceRange[activeLevel];
    if (!newProduct.name.trim()) { toast.error('Name required'); return; }
    if (isNaN(price) || price < min || price > max) {
      toast.error(`${MEMBERSHIP_LABELS[activeLevel]} product prices must be $${min}–$${max}.`);
      return;
    }
    const name = newProduct.name.trim();
    const existingImages = new Set(warehouse[activeLevel][addDay][addGroup].map(product => product.image));
    const image = newProduct.image.trim() || uniqueProductPhoto(`manual-add-${Date.now()}`, activeLevel, existingImages);
    if (!isAllowedProductImage(image)) { toast.error('Use an uploaded product image or an extracted catalog image.'); return; }
    const duplicateError = getGroupDuplicateError(warehouse[activeLevel], addDay, addGroup, { name, image });
    if (duplicateError) { toast.error(duplicateError); return; }

    const product: Product = {
      id: `added-${Date.now()}`,
      name,
      image,
      price,
      description: newProduct.description,
      commission: isNaN(commission) ? 0.5 : commission,
      assigned: 0,
      total: 0,
    };

    setWarehouse(prev => {
      const updated: WarehouseData = JSON.parse(JSON.stringify(prev));
      updated[activeLevel][addDay][addGroup] = [...updated[activeLevel][addDay][addGroup], product];
      return updated;
    });
    // Persist addition to DB
    saveWarehouseEdit({
      id: product.id,
      level: activeLevel,
      day: addDay,
      grp: addGroup,
      name: product.name,
      image: product.image,
      price: product.price,
      description: product.description,
      commission: product.commission,
      is_deleted: false,
      is_added: true,
    });
    toast.success('Product added');
    setNewProduct({ name: '', image: '', price: '', description: '', commission: '0.5' });
    setAddDialog(false);
  };

  const openBulkUpload = (day: number, group: 'a' | 'b') => {
    setBulkDay(day);
    setBulkGroup(group);
    setBulkItems([]);
    setBulkPrice('30');
    setBulkCommission('0.5');
    bulkFileRef.current?.click();
  };

  const handleBulkFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    const items = await Promise.all(files.map(file => new Promise<{ name: string; image: string; selected: boolean }>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Product';
        resolve({ name: baseName, image: reader.result as string, selected: true });
      };
      reader.readAsDataURL(file);
    })));
    setBulkItems(prev => [...prev, ...items]);
    setBulkDialog(true);
  };

  const handleBulkAdd = () => {
    const selectedItems = bulkItems.filter(it => it.selected);
    if (selectedItems.length === 0) { toast.error('Select at least one product to upload'); return; }
    const price = parseFloat(bulkPrice);
    const commission = parseFloat(bulkCommission);
    const { min, max } = levelPriceRange[activeLevel];
    if (isNaN(price) || price < min || price > max) {
      toast.error(`${MEMBERSHIP_LABELS[activeLevel]} product prices must be $${min}–$${max}.`);
      return;
    }
    if (isNaN(commission) || commission < 0) { toast.error('Invalid commission'); return; }

    const existingNames = new Set(warehouse[activeLevel][bulkDay][bulkGroup].map(p => p.name.toLowerCase()));
    const existingImages = new Set(warehouse[activeLevel][bulkDay][bulkGroup].map(p => p.image));
    const seenImages = new Set<string>();
    for (const item of selectedItems) {
      if (existingImages.has(item.image) || seenImages.has(item.image)) {
        toast.error('A selected image is already used in this group.');
        return;
      }
      seenImages.add(item.image);
    }

    const newProducts: Product[] = [];
    const now = Date.now();
    selectedItems.forEach((item, idx) => {
      let name = item.name.trim() || `Product ${idx + 1}`;
      let suffix = 1;
      const original = name;
      while (existingNames.has(name.toLowerCase())) {
        suffix += 1;
        name = `${original} ${suffix}`;
      }
      existingNames.add(name.toLowerCase());
      newProducts.push({
        id: `bulk-${now}-${idx}`,
        name,
        image: item.image,
        price,
        description: '',
        commission,
        assigned: 0,
        total: 0,
      });
    });

    setWarehouse(prev => {
      const updated: WarehouseData = JSON.parse(JSON.stringify(prev));
      updated[activeLevel][bulkDay][bulkGroup] = [...updated[activeLevel][bulkDay][bulkGroup], ...newProducts];
      return updated;
    });

    newProducts.forEach(p => saveWarehouseEdit({
      id: p.id,
      level: activeLevel,
      day: bulkDay,
      grp: bulkGroup,
      name: p.name,
      image: p.image,
      price: p.price,
      description: p.description,
      commission: p.commission,
      is_deleted: false,
      is_added: true,
    }));

    toast.success(`${newProducts.length} product${newProducts.length === 1 ? '' : 's'} added`);
    setBulkItems([]);
    setBulkDialog(false);
  };

  const profit = (price: number, comm: number) => ((price * comm) / 100).toFixed(2);


  // Premium product handlers
  const persistPremium = (items: PremiumProduct[]) => {
    const updated = { ...premiumProducts, [activeLevel]: items };
    setPremiumProducts(updated);
    savePremiumWarehouse(updated);
  };

  const handlePremiumFileUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'add' | 'edit' | 'add2' | 'edit2') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      if (target === 'add') setNewPremium(p => ({ ...p, image: url }));
      else if (target === 'add2') setNewPremium(p => ({ ...p, image2: url }));
      else if (target === 'edit') setEditPremiumForm(p => ({ ...p, image: url }));
      else if (target === 'edit2') setEditPremiumForm(p => ({ ...p, image2: url }));
    };
    reader.readAsDataURL(file);
  };

  const openPremiumEdit = (p: PremiumProduct) => {
    setEditPremium(p);
    setEditPremiumForm({ name: p.name, image: p.image, price: p.price.toString(), commission: p.commission.toString(), description: p.description, name2: p.name2 || '', image2: p.image2 || '', price2: (p.price2 || 0).toString() });
  };

  const handlePremiumEditSave = () => {
    if (!editPremium) return;
    const price = parseFloat(editPremiumForm.price);
    const price2 = parseFloat(editPremiumForm.price2);
    const commission = parseFloat(editPremiumForm.commission);
    const { min, max } = levelPriceRange[activeLevel];
    if (isNaN(price) || price < min || price > max) {
      toast.error(`Product 1 must be priced from $${min} to $${max}.`);
      return;
    }
    if (isNaN(price2) || price2 < min || price2 > max) {
      toast.error(`Product 2 must be priced from $${min} to $${max}.`);
      return;
    }
    if (isNaN(commission) || commission < 0) { toast.error('Invalid commission'); return; }
    if (!isAllowedProductImage(editPremiumForm.image) || !isAllowedProductImage(editPremiumForm.image2)) {
      toast.error('Use uploaded product images or extracted catalog images for both products.');
      return;
    }
    const duplicateError = getPremiumDuplicateError(premiumProducts[activeLevel], {
      id: editPremium.id,
      image: editPremiumForm.image,
      image2: editPremiumForm.image2,
    });
    if (duplicateError) { toast.error(duplicateError); return; }
    persistPremium(premiumProducts[activeLevel].map(p =>
      p.id === editPremium.id ? { ...p, name: editPremiumForm.name.trim() || p.name, image: editPremiumForm.image, price, commission, description: editPremiumForm.description, name2: editPremiumForm.name2.trim() || p.name2, image2: editPremiumForm.image2, price2 } : p
    ));
    toast.success('Premium product updated');
    setEditPremium(null);
  };

  const handlePremiumDelete = (id: string) => {
    persistPremium(premiumProducts[activeLevel].filter(p => p.id !== id));
    toast.success('Premium product removed');
  };

  const handlePremiumAdd = () => {
    if (!newPremium.name.trim()) { toast.error('Product 1 name required'); return; }
    if (!newPremium.name2.trim()) { toast.error('Product 2 name required'); return; }
    const price = parseFloat(newPremium.price);
    const price2 = parseFloat(newPremium.price2);
    const commission = parseFloat(newPremium.commission);
    const { min, max } = levelPriceRange[activeLevel];
    if (isNaN(price) || price < min || price > max) {
      toast.error(`Product 1 must be priced from $${min} to $${max}.`);
      return;
    }
    if (isNaN(price2) || price2 < min || price2 > max) {
      toast.error(`Product 2 must be priced from $${min} to $${max}.`);
      return;
    }
    if (!isAllowedProductImage(newPremium.image) || !isAllowedProductImage(newPremium.image2)) {
      toast.error('Upload an image for each product before adding the premium pair.');
      return;
    }
    const duplicateError = getPremiumDuplicateError(premiumProducts[activeLevel], {
      image: newPremium.image,
      image2: newPremium.image2,
    });
    if (duplicateError) { toast.error(duplicateError); return; }
    persistPremium([...premiumProducts[activeLevel], {
      id: `premium-${Date.now()}`, name: newPremium.name.trim(), image: newPremium.image,
      price, commission: isNaN(commission) ? 5 : commission, description: newPremium.description,
      name2: newPremium.name2.trim(), image2: newPremium.image2, price2,
    }]);
    toast.success('Premium product added');
    setNewPremium({ name: '', image: '', price: '', commission: '', description: '', name2: '', image2: '', price2: '' });
    setAddPremiumOpen(false);
  };

  const renderProductGrid = (products: Product[], day: number, group: 'a' | 'b') => (
    <>
      <div className="flex justify-end gap-2 mb-2">
        <Button size="sm" variant="outline" onClick={() => openBulkUpload(day, group)} className="text-xs">
          <ImageIcon className="h-3 w-3 mr-1" /> Bulk Upload Photos
        </Button>
        <Button size="sm" onClick={() => { setAddDay(day); setAddGroup(group); setAddDialog(true); }} className="text-xs">
          <Plus className="h-3 w-3 mr-1" /> Add Product
        </Button>
      </div>
      {products.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground text-sm">No products in this group yet.</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {products.map(p => (
            <div key={p.id} className="rounded-xl border bg-card shadow-sm flex flex-col overflow-hidden">
              <div className="aspect-[4/3] bg-muted flex items-center justify-center overflow-hidden">
                {p.image ? (
                  <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="h-10 w-10 text-muted-foreground/40" />
                )}
              </div>
              <div className="p-3 space-y-1 flex-1">
                <p
                  className="text-sm font-semibold truncate cursor-pointer hover:text-primary select-none"
                  onDoubleClick={() => window.open(`https://www.google.com/search?q=${encodeURIComponent(p.name)}`, '_blank', 'noopener,noreferrer')}
                  title="Double-click to search on Google"
                >{p.name}</p>
                <p className="text-sm font-bold text-primary">${p.price}</p>
                <p className="text-xs text-accent">{p.commission}% comm</p>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Users className="h-3 w-3" /> {p.assigned}/{p.total}
                </div>
              </div>
              <div className="border-t flex">
                <button className="flex-1 py-2 text-xs text-muted-foreground hover:bg-muted/50 transition-colors" />
                <button onClick={() => openEdit(p)} className="flex-1 py-2 flex items-center justify-center text-xs text-muted-foreground hover:bg-muted/50 border-x transition-colors">
                  <Edit className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => handleDelete(p.id, day, group)} className="flex-1 py-2 flex items-center justify-center text-xs text-destructive hover:bg-destructive/10 transition-colors">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Product Warehouse</h1>
      </div>

      {/* Level tabs */}
      <Tabs value={activeLevel} onValueChange={v => { setActiveLevel(v as MembershipLevel); setOpenDay(null); setOpenGroup(null); }}>
        <TabsList className="w-full grid grid-cols-5">
          {levels.map(l => (
            <TabsTrigger key={l} value={l} className="text-xs">{MEMBERSHIP_LABELS[l]}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Collapsible Days -> Groups -> Products */}
      <div className="space-y-2">
        {Array.from({ length: 5 }, (_, i) => i + 1).map(day => (
          <Collapsible
            key={day}
            open={openDay === day}
            onOpenChange={(isOpen) => { setOpenDay(isOpen ? day : null); setOpenGroup(null); }}
          >
            <CollapsibleTrigger asChild>
              <Button
                variant={openDay === day ? 'default' : 'outline'}
                className="w-full justify-between text-sm font-semibold"
              >
                <span>Day {day}</span>
                <span className="text-xs opacity-70">
                  {warehouse[activeLevel][day].a.length + warehouse[activeLevel][day].b.length} products
                </span>
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="pl-4 pt-2 space-y-2">
              {(['a', 'b'] as const).map(group => (
                <Collapsible
                  key={group}
                  open={openDay === day && openGroup === group}
                  onOpenChange={(isOpen) => setOpenGroup(isOpen ? group : null)}
                >
                  <CollapsibleTrigger asChild>
                    <Button
                      variant={openGroup === group ? 'secondary' : 'ghost'}
                      className="w-full justify-between text-sm"
                      size="sm"
                    >
                      <span>Group {group.toUpperCase()}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {warehouse[activeLevel][day][group].length} items
                      </Badge>
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-3 pb-2">
                    {renderProductGrid(warehouse[activeLevel][day][group], day, group)}
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </CollapsibleContent>
          </Collapsible>
        ))}
      </div>

      {/* Premium Products Section */}
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="w-full justify-between text-sm font-semibold">
            <span>⭐ Premium Products — {MEMBERSHIP_LABELS[activeLevel]}</span>
            <span className="text-xs opacity-70">{premiumProducts[activeLevel].length} products</span>
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-3 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">High-value products assigned during task creation</p>
            <Button size="sm" onClick={() => setAddPremiumOpen(true)} className="gap-1">
              <Plus className="h-3 w-3" /> Add Premium
            </Button>
          </div>
          {premiumProducts[activeLevel].length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm border rounded-xl">No premium products for {MEMBERSHIP_LABELS[activeLevel]} level.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {premiumProducts[activeLevel].map(p => (
                <div key={p.id} className="rounded-xl border-2 border-amber-400/30 bg-gradient-to-b from-amber-50/50 to-card dark:from-amber-950/20 shadow-sm flex flex-col overflow-hidden">
                  <Badge className="mx-3 mt-3 w-fit bg-amber-500 text-white text-[9px]">PREMIUM COMBO</Badge>
                  {/* Product 1 */}
                  <div className="flex items-start gap-3 px-3 pt-2 pb-2 border-b border-amber-400/15">
                    <div className="w-20 h-20 rounded-lg bg-muted flex items-center justify-center overflow-hidden flex-shrink-0">
                      {p.image ? <img src={p.image} alt={p.name} className="w-full h-full object-cover" /> : <ImageIcon className="h-8 w-8 text-muted-foreground/40" />}
                    </div>
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{p.name}</p>
                      <p className="text-sm font-bold text-primary">${p.price.toLocaleString()}</p>
                      <p className="text-xs text-muted-foreground">Profit: ${profit(p.price, p.commission)}</p>
                    </div>
                  </div>
                  {/* Product 2 */}
                  <div className="flex items-start gap-3 px-3 pt-2 pb-2">
                    <div className="w-20 h-20 rounded-lg bg-muted flex items-center justify-center overflow-hidden flex-shrink-0">
                      {p.image2 ? <img src={p.image2} alt={p.name2} className="w-full h-full object-cover" /> : <ImageIcon className="h-8 w-8 text-muted-foreground/40" />}
                    </div>
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{p.name2 || 'Product 2'}</p>
                      <p className="text-sm font-bold text-primary">${(p.price2 || 0).toLocaleString()}</p>
                      <p className="text-xs text-muted-foreground">Profit: ${profit(p.price2 || 0, p.commission)}</p>
                    </div>
                  </div>
                  {/* Shared info */}
                  <div className="px-3 pb-2">
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">{p.commission}% commission (shared)</p>
                    <p className="text-xs text-muted-foreground font-semibold">Combined: ${(p.price + (p.price2 || 0)).toLocaleString()} · Total Profit: ${profit(p.price + (p.price2 || 0), p.commission)}</p>
                  </div>
                  <div className="border-t flex">
                    <button onClick={() => openPremiumEdit(p)} className="flex-1 py-2 flex items-center justify-center text-xs text-muted-foreground hover:bg-muted/50 transition-colors"><Edit className="h-3.5 w-3.5 mr-1" />Edit</button>
                    <button onClick={() => handlePremiumDelete(p.id)} className="flex-1 py-2 flex items-center justify-center text-xs text-destructive hover:bg-destructive/10 border-l transition-colors"><Trash2 className="h-3.5 w-3.5 mr-1" />Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CollapsibleContent>
      </Collapsible>

      {/* Edit Dialog */}
      <Dialog open={!!editProduct} onOpenChange={() => setEditProduct(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Product</DialogTitle>
            <DialogDescription>Update product details</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Product Name</Label>
              <Input value={editForm.name} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} placeholder="Product name" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Poster Photo/Video URL</Label>
              <Input value={editForm.image} onChange={e => setEditForm(p => ({ ...p, image: e.target.value }))} placeholder="Upload image or use /images/products/..." />
              <input ref={editFileRef} type="file" accept="image/*" className="hidden" onChange={e => handleFileUpload(e, 'edit')} />
              <Button size="sm" variant="outline" className="text-xs w-full" onClick={() => editFileRef.current?.click()}>
                Upload Image
              </Button>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea value={editForm.description} onChange={e => setEditForm(p => ({ ...p, description: e.target.value }))} rows={3} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Amount ($)</Label>
                <Input type="number" min="0" step="0.01" value={editForm.price} onChange={e => setEditForm(p => ({ ...p, price: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Commission (%)</Label>
                <Input type="number" min="0" step="0.1" value={editForm.commission} onChange={e => setEditForm(p => ({ ...p, commission: e.target.value }))} />
              </div>
            </div>
            <p className="text-xs text-accent font-medium">
              Profit: ${profit(parseFloat(editForm.price) || 0, parseFloat(editForm.commission) || 0)}
            </p>
          </div>
          <DialogFooter>
            <Button className="w-full" onClick={handleEditSave}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Dialog */}
      <Dialog open={addDialog} onOpenChange={setAddDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Product</DialogTitle>
            <DialogDescription>Day {addDay}, Group {addGroup.toUpperCase()} — {MEMBERSHIP_LABELS[activeLevel]}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Product Name</Label>
              <Input value={newProduct.name} onChange={e => setNewProduct(p => ({ ...p, name: e.target.value }))} placeholder="Product name" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Image URL</Label>
              <Input value={newProduct.image} onChange={e => setNewProduct(p => ({ ...p, image: e.target.value }))} placeholder="Upload image or use /images/products/..." />
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={e => handleFileUpload(e, 'add')} />
              <Button size="sm" variant="outline" className="text-xs w-full" onClick={() => fileInputRef.current?.click()}>
                Upload Image
              </Button>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea value={newProduct.description} onChange={e => setNewProduct(p => ({ ...p, description: e.target.value }))} rows={3} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Price ($)</Label>
                <Input type="number" min="0" step="0.01" value={newProduct.price} onChange={e => setNewProduct(p => ({ ...p, price: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Commission (%)</Label>
                <Input type="number" min="0" step="0.1" value={newProduct.commission} onChange={e => setNewProduct(p => ({ ...p, commission: e.target.value }))} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAddDialog(false)}>Cancel</Button>
            <Button size="sm" onClick={handleAdd}>Add Product</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Upload */}
      <input ref={bulkFileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleBulkFiles} />
      <Dialog open={bulkDialog} onOpenChange={setBulkDialog}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bulk Upload Photos</DialogTitle>
            <DialogDescription>
              {bulkItems.filter(i => i.selected).length} of {bulkItems.length} selected — Day {bulkDay}, Group {bulkGroup.toUpperCase()} — {MEMBERSHIP_LABELS[activeLevel]}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Default Price ($)</Label>
                <Input type="number" min="0" step="0.01" value={bulkPrice} onChange={e => setBulkPrice(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Default Commission (%)</Label>
                <Input type="number" min="0" step="0.1" value={bulkCommission} onChange={e => setBulkCommission(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Tick the products you want to upload. Double-tap a product name to search it on Google.</p>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" className="text-xs h-7" onClick={() => setBulkItems(items => items.map(it => ({ ...it, selected: true })))}>Select all</Button>
                <Button type="button" variant="ghost" size="sm" className="text-xs h-7" onClick={() => setBulkItems(items => items.map(it => ({ ...it, selected: false })))}>Clear</Button>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[40vh] overflow-y-auto pr-1">
              {bulkItems.map((item, idx) => (
                <div key={idx} className={`rounded-lg border bg-card overflow-hidden transition ${item.selected ? 'ring-2 ring-primary' : 'opacity-60'}`}>
                  <div className="relative aspect-square bg-muted overflow-hidden cursor-pointer" onClick={() => setBulkItems(items => items.map((it, i) => i === idx ? { ...it, selected: !it.selected } : it))}>
                    <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={() => setBulkItems(items => items.map((it, i) => i === idx ? { ...it, selected: !it.selected } : it))}
                      onClick={e => e.stopPropagation()}
                      className="absolute top-1 left-1 h-4 w-4 accent-primary"
                    />
                  </div>
                  <div className="p-1.5 flex items-center gap-1">
                    <Input
                      value={item.name}
                      onChange={e => setBulkItems(items => items.map((it, i) => i === idx ? { ...it, name: e.target.value } : it))}
                      onDoubleClick={() => window.open(`https://www.google.com/search?q=${encodeURIComponent(item.name)}`, '_blank', 'noopener,noreferrer')}
                      title="Double-click to search on Google"
                      className="h-7 text-xs"
                    />
                    <button
                      onClick={() => setBulkItems(items => items.filter((_, i) => i !== idx))}
                      className="text-destructive hover:bg-destructive/10 rounded p-1"
                      type="button"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => bulkFileRef.current?.click()}>Add More</Button>
            <Button variant="outline" size="sm" onClick={() => setBulkDialog(false)}>Cancel</Button>
            <Button size="sm" onClick={handleBulkAdd}>Add {bulkItems.filter(i => i.selected).length} Selected</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Premium Edit Dialog */}
      <Dialog open={!!editPremium} onOpenChange={() => setEditPremium(null)}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit Premium Combo</DialogTitle><DialogDescription>Update both products in this combo</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <p className="text-xs font-bold text-amber-600 uppercase">Product 1</p>
            <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={editPremiumForm.name} onChange={e => setEditPremiumForm(p => ({ ...p, name: e.target.value }))} /></div>
            <div className="space-y-1">
              <Label className="text-xs">Image</Label>
              <Input value={editPremiumForm.image} onChange={e => setEditPremiumForm(p => ({ ...p, image: e.target.value }))} placeholder="Upload image or use /images/products/..." />
              <input ref={editPremiumFileRef} type="file" accept="image/*" className="hidden" onChange={e => handlePremiumFileUpload(e, 'edit')} />
              <Button size="sm" variant="outline" className="text-xs w-full" onClick={() => editPremiumFileRef.current?.click()}>Upload Image</Button>
            </div>
            <div className="space-y-1"><Label className="text-xs">Price ($)</Label><Input type="number" min="0" step="0.01" value={editPremiumForm.price} onChange={e => setEditPremiumForm(p => ({ ...p, price: e.target.value }))} /></div>
            <p className="text-xs text-muted-foreground">Profit: ${profit(parseFloat(editPremiumForm.price) || 0, parseFloat(editPremiumForm.commission) || 0)}</p>

            <div className="border-t pt-3" />
            <p className="text-xs font-bold text-amber-600 uppercase">Product 2</p>
            <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={editPremiumForm.name2} onChange={e => setEditPremiumForm(p => ({ ...p, name2: e.target.value }))} /></div>
            <div className="space-y-1">
              <Label className="text-xs">Image</Label>
              <Input value={editPremiumForm.image2} onChange={e => setEditPremiumForm(p => ({ ...p, image2: e.target.value }))} placeholder="Upload image or use /images/products/..." />
              <input ref={editPremiumFile2Ref} type="file" accept="image/*" className="hidden" onChange={e => handlePremiumFileUpload(e, 'edit2')} />
              <Button size="sm" variant="outline" className="text-xs w-full" onClick={() => editPremiumFile2Ref.current?.click()}>Upload Image</Button>
            </div>
            <div className="space-y-1"><Label className="text-xs">Price ($)</Label><Input type="number" min="0" step="0.01" value={editPremiumForm.price2} onChange={e => setEditPremiumForm(p => ({ ...p, price2: e.target.value }))} /></div>
            <p className="text-xs text-muted-foreground">Profit: ${profit(parseFloat(editPremiumForm.price2) || 0, parseFloat(editPremiumForm.commission) || 0)}</p>

            <div className="border-t pt-3" />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs">Commission % (shared)</Label><Input type="number" min="0" step="0.1" value={editPremiumForm.commission} onChange={e => setEditPremiumForm(p => ({ ...p, commission: e.target.value }))} /></div>
              <div className="space-y-1"><Label className="text-xs">Description</Label><Input value={editPremiumForm.description} onChange={e => setEditPremiumForm(p => ({ ...p, description: e.target.value }))} /></div>
            </div>
          </div>
          <DialogFooter><Button className="w-full" onClick={handlePremiumEditSave}>Save Changes</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Premium Add Dialog */}
      <Dialog open={addPremiumOpen} onOpenChange={setAddPremiumOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Add Premium Combo</DialogTitle><DialogDescription>{MEMBERSHIP_LABELS[activeLevel]} — Two products submitted as one package</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <p className="text-xs font-bold text-amber-600 uppercase">Product 1</p>
            <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={newPremium.name} onChange={e => setNewPremium(p => ({ ...p, name: e.target.value }))} placeholder="Product 1 name" /></div>
            <div className="space-y-1">
              <Label className="text-xs">Image</Label>
              <Input value={newPremium.image} onChange={e => setNewPremium(p => ({ ...p, image: e.target.value }))} placeholder="Upload image or use /images/products/..." />
              <input ref={premiumFileRef} type="file" accept="image/*" className="hidden" onChange={e => handlePremiumFileUpload(e, 'add')} />
              <Button size="sm" variant="outline" className="text-xs w-full" onClick={() => premiumFileRef.current?.click()}>Upload Image</Button>
            </div>
            <div className="space-y-1"><Label className="text-xs">Price ($)</Label><Input type="number" min="0" step="0.01" value={newPremium.price} onChange={e => setNewPremium(p => ({ ...p, price: e.target.value }))} /></div>

            <div className="border-t pt-3" />
            <p className="text-xs font-bold text-amber-600 uppercase">Product 2</p>
            <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={newPremium.name2} onChange={e => setNewPremium(p => ({ ...p, name2: e.target.value }))} placeholder="Product 2 name" /></div>
            <div className="space-y-1">
              <Label className="text-xs">Image</Label>
              <Input value={newPremium.image2} onChange={e => setNewPremium(p => ({ ...p, image2: e.target.value }))} placeholder="Upload image or use /images/products/..." />
              <input ref={premiumFile2Ref} type="file" accept="image/*" className="hidden" onChange={e => handlePremiumFileUpload(e, 'add2')} />
              <Button size="sm" variant="outline" className="text-xs w-full" onClick={() => premiumFile2Ref.current?.click()}>Upload Image</Button>
            </div>
            <div className="space-y-1"><Label className="text-xs">Price ($)</Label><Input type="number" min="0" step="0.01" value={newPremium.price2} onChange={e => setNewPremium(p => ({ ...p, price2: e.target.value }))} /></div>

            <div className="border-t pt-3" />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs">Commission % (shared)</Label><Input type="number" min="0" step="0.1" value={newPremium.commission} onChange={e => setNewPremium(p => ({ ...p, commission: e.target.value }))} /></div>
              <div className="space-y-1"><Label className="text-xs">Description</Label><Input value={newPremium.description} onChange={e => setNewPremium(p => ({ ...p, description: e.target.value }))} /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAddPremiumOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handlePremiumAdd}>Add Combo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
