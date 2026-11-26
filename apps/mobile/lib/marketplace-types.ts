import type {
  BoundingBox,
  Material,
  ModelMetadata,
  Order,
  ProviderType,
  Quality,
  Sort,
} from '@forge/types';

export type { BoundingBox, ModelFormat, ModelMetadata } from '@forge/types';

export interface ModelDetails extends ModelMetadata {
  viewUrl: string;
}

export interface ProviderResult {
  id: string;
  type?: ProviderType;
  displayName: string;
  description?: string | null;
  photoUrl?: string | null;
  isVerified?: boolean;
  distanceKm: number | null;
  estimate: number;
  availability: string;
  fits: boolean;
  etaHours: number | null;
  buildVolume: BoundingBox;
}

export interface ProviderSearchInput {
  modelId: string;
  material: Material;
  sort: Sort;
}

export interface EstimateInput {
  modelId: string;
  material: Material;
  quality: Quality;
  quantity: number;
}

export interface EstimateResult {
  estimate: number;
}

export type MarketplaceOrder = Order;

export interface CreateMarketplaceOrderInput extends EstimateInput {
  providerId: string;
  color?: string;
}

/**
 * Mobile-local display summary for the public maker profile at `/maker/:id`.
 *
 * IMPORTANT: `rating`, `reviewCount`, `completedJobs`, `responseTimeHours` and
 * `reviews` are PROTOTYPE / DISPLAY-ONLY data. The shared API contract does not
 * expose ratings yet, so real API mode deliberately returns `null` / `[]`.
 * They live here instead of `@forge/types` until the contract adds them.
 */
export interface PublicProviderReview {
  id: string;
  author: string;
  rating: number;
  body: string;
  createdAt: string;
}

export interface PublicProviderSummary {
  id: string;
  displayName: string;
  type: ProviderType | null;
  isVerified: boolean | null;
  description: string | null;
  photoUrl: string | null;
  pickupArea: string | null;
  distanceKm: number | null;
  availability: string | null;
  etaHours: number | null;
  buildVolume: BoundingBox | null;
  materials: Material[];
  estimate: number | null;
  /** Prototype/display-only until the shared API contract adds ratings. */
  rating: number | null;
  /** Prototype/display-only until the shared API contract adds ratings. */
  reviewCount: number | null;
  /** Prototype/display-only until the shared API contract adds provider stats. */
  completedJobs: number | null;
  /** Prototype/display-only until the shared API contract adds provider stats. */
  responseTimeHours: number | null;
  /** Mock mode only; always empty in real mode. */
  reviews: PublicProviderReview[];
}
