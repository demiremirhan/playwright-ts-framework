import type { APIRequestContext, APIResponse } from '@playwright/test';

const PRODUCTS = '/products';

/** Same limit as `api.timeout.ms` in the Selenium suite: slower responses fail the test. */
const TIMEOUT_MS = 10_000;

/**
 * Thin client for the DummyJSON products endpoints.
 * Returns raw responses; status and body assertions live in the specs.
 */
export class ProductsApi {
  constructor(private readonly request: APIRequestContext) {}

  getById(id: number): Promise<APIResponse> {
    return this.request.get(`${PRODUCTS}/${id}`, { timeout: TIMEOUT_MS });
  }

  getPage(limit: number, skip: number): Promise<APIResponse> {
    return this.request.get(PRODUCTS, { params: { limit, skip }, timeout: TIMEOUT_MS });
  }

  search(query: string): Promise<APIResponse> {
    return this.request.get(`${PRODUCTS}/search`, { params: { q: query }, timeout: TIMEOUT_MS });
  }
}
