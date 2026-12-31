import { supabase } from '@/integrations/supabase/client';
import { sampleMixedProducts, verifiedProductCatalog } from '@/data/verifiedProductCatalog';

export interface HomepageContentItem {
  id: string;
  title: string;
  type: 'banner' | 'feature' | 'promo';
  url: string;
  description?: string;
}

export interface CarouselPoster {
  id: string;
  title: string;
  url: string;
}

export interface CarouselProduct {
  id: number;
  title: string;
  price: number;
  image: string;
  brand: string;
  tag: string;
  rating: number;
  reviews: number;
  likes: number;
  sold: number;
}

type MembershipLevel = 'normal' | 'silver' | 'gold' | 'platinum' | 'diamond';
const MEMBERSHIP_LEVELS: MembershipLevel[] = ['normal', 'silver', 'gold', 'platinum', 'diamond'];

const defaultCarouselProductsByLevel = Object.fromEntries(
  MEMBERSHIP_LEVELS.map((level, index) => [
    level,
    sampleMixedProducts(verifiedProductCatalog[level], 8, 7241 + index * 137).map((product, productIndex) => ({
      id: productIndex + 1,
      title: product.name,
      price: product.price,
      image: product.img,
      brand: 'Upwave',
      tag: 'FEATURED',
      rating: 4.7,
      reviews: 1200 + productIndex * 137,
      likes: 850 + productIndex * 93,
      sold: 4200 + productIndex * 511,
    })),
  ]),
) as Record<MembershipLevel, CarouselProduct[]>;

function getCarouselKey(level: MembershipLevel): string {
  return `dm_carousel_products_v3_${level}`;
}

export function getCarouselProducts(level?: MembershipLevel): CarouselProduct[] {
  if (!level) {
    try {
      const data = localStorage.getItem('dm_carousel_products_v3');
      return data ? JSON.parse(data) : defaultCarouselProductsByLevel.normal;
    } catch { return defaultCarouselProductsByLevel.normal; }
  }
  try {
    const data = localStorage.getItem(getCarouselKey(level));
    if (data) return JSON.parse(data);
    return defaultCarouselProductsByLevel[level];
  } catch { return defaultCarouselProductsByLevel[level]; }
}

export function saveCarouselProducts(products: CarouselProduct[], level?: MembershipLevel) {
  if (level) {
    localStorage.setItem(getCarouselKey(level), JSON.stringify(products));
  } else {
    localStorage.setItem('dm_carousel_products_v3', JSON.stringify(products));
  }
}

export function getAllLevelCarouselProducts(): Record<MembershipLevel, CarouselProduct[]> {
  const result = {} as Record<MembershipLevel, CarouselProduct[]>;
  for (const level of MEMBERSHIP_LEVELS) {
    result[level] = getCarouselProducts(level);
  }
  return result;
}

export { MEMBERSHIP_LEVELS, type MembershipLevel as ContentMembershipLevel };
