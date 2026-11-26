import AsyncStorage from "@react-native-async-storage/async-storage";
import type {
  PublicProviderReview,
  PublicProviderSummary,
} from "./marketplace-types";

const STORAGE_KEY = "forge.provider-ratings.v1";

/** A rating stays on the device until the API contract exposes reviews. */
export interface StoredProviderRating extends PublicProviderReview {
  providerId: string;
  orderId: string;
}

function isStoredRating(value: unknown): value is StoredProviderRating {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<StoredProviderRating>;
  return (
    typeof item.id === "string" &&
    typeof item.providerId === "string" &&
    typeof item.orderId === "string" &&
    typeof item.author === "string" &&
    typeof item.rating === "number" &&
    Number.isFinite(item.rating) &&
    typeof item.body === "string" &&
    typeof item.createdAt === "string"
  );
}

async function readAll(): Promise<StoredProviderRating[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isStoredRating) : [];
  } catch {
    return [];
  }
}

async function writeAll(ratings: StoredProviderRating[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(ratings));
}

function newestFirst(a: PublicProviderReview, b: PublicProviderReview): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

export async function listProviderRatings(
  providerId: string,
): Promise<PublicProviderReview[]> {
  const ratings = await readAll();
  return ratings
    .filter((rating) => rating.providerId === providerId)
    .sort(newestFirst)
    .map(({ id, author, rating, body, createdAt }) => ({
      id,
      author,
      rating,
      body,
      createdAt,
    }));
}

export async function findRatingForOrder(
  orderId: string,
): Promise<StoredProviderRating | null> {
  const ratings = await readAll();
  return ratings.find((rating) => rating.orderId === orderId) ?? null;
}

export async function saveProviderRating(input: {
  providerId: string;
  orderId: string;
  author: string;
  rating: number;
  body: string;
}): Promise<StoredProviderRating> {
  if (!Number.isFinite(input.rating)) {
    throw new Error("Choose a star rating before submitting.");
  }
  const entry: StoredProviderRating = {
    id: `local-rating-${input.orderId}`,
    providerId: input.providerId,
    orderId: input.orderId,
    author: input.author.trim() || "Forge Maker",
    rating: Math.max(1, Math.min(5, Math.round(input.rating))),
    body: input.body.trim(),
    createdAt: new Date().toISOString(),
  };
  const ratings = (await readAll()).filter(
    (rating) => rating.orderId !== input.orderId,
  );
  await writeAll([...ratings, entry]);
  return entry;
}

/** Merge locally saved customer ratings into the public maker profile. */
export function mergeProviderRatings(
  provider: PublicProviderSummary,
  localReviews: PublicProviderReview[],
): PublicProviderSummary {
  if (localReviews.length === 0) return provider;

  const reviews = [...provider.reviews, ...localReviews].sort(newestFirst);
  const baseCount = provider.reviewCount ?? provider.reviews.length;
  const baseTotal = provider.rating === null ? 0 : provider.rating * baseCount;
  const localTotal = localReviews.reduce((sum, review) => sum + review.rating, 0);
  const reviewCount = baseCount + localReviews.length;
  const rating = Number(((baseTotal + localTotal) / reviewCount).toFixed(2));

  return { ...provider, rating, reviewCount, reviews };
}
