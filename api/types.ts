/**
 * Shapes of the DummyJSON products API (https://dummyjson.com/docs/products), limited to the
 * fields the tests read. Compile-time only: they do not validate the response at runtime.
 */
export interface Product {
  id: number;
  title: string;
  description: string;
  category: string;
  price: number;
  discountPercentage: number;
  rating: number;
  stock: number;
  /** Not every product has a brand (e.g. groceries). */
  brand?: string;
  sku: string;
  tags: string[];
  thumbnail: string;
  images: string[];
}

export interface ProductList {
  products: Product[];
  total: number;
  skip: number;
  limit: number;
}
