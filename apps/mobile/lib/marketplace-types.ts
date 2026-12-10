import type {
  BoundingBox,
  Material,
  ModelMetadata,
  Order,
  PaymentMethod,
  ProviderType,
  Quality,
  Sort,
} from '@forge/types';

export type {
  AiDesignPart,
  AiDesignSpec,
  AiModelEngine,
  BoundingBox,
  GenerateModelInput,
  GenerateModelResult,
  ModelFormat,
  ModelMetadata,
} from '@forge/types';

export interface ModelDetails extends ModelMetadata {
  viewUrl: string;
}

export interface ModelListItem extends ModelMetadata {
  viewUrl?: string;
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
  lat?: number;
  lng?: number;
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
  paymentMethod?: PaymentMethod;
}

/**
 * Mobile-local display summary for the public maker profile at `/maker/:id`.
 *
 * The shared API contract does not expose ratings yet. Mock mode supplies
 * sample reviews, and customer ratings submitted after a print are saved on
 * the device then merged into this summary for display until the contract
 * adds a real reviews endpoint.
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
  /** Sample data in mock mode; merged with locally saved customer ratings. */
  rating: number | null;
  /** Sample data in mock mode; merged with locally saved customer ratings. */
  reviewCount: number | null;
  /** Sample data in mock mode; real mode counts completed orders on this device. */
  completedJobs: number | null;
  /** Sample reviews in mock mode, plus locally saved customer ratings. */
  reviews: PublicProviderReview[];
}
