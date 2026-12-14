import type { APIResponse } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import type { Product, ProductList } from '../../api/types';

/** Same contract as `SpecFactory.ok200()` in the Selenium suite (the timeout is set in the client). */
function expectOkJson(response: APIResponse): void {
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/json');
}

test.describe('Products API', () => {
  test('GET /products/1 returns a product with valid fields', async ({ productsApi }) => {
    const response = await productsApi.getById(1);
    expectOkJson(response);

    const product = (await response.json()) as Product;
    expect(product.id).toBe(1);
    expect(product.title).toMatch(/\S/);
    expect(product.price).toBeGreaterThan(0);
    expect(product.rating).toBeGreaterThanOrEqual(0);
    expect(product.rating).toBeLessThanOrEqual(5);
    expect(product.stock).toBeGreaterThanOrEqual(0);
    expect(product.thumbnail).toMatch(/^https:\/\//);
  });

  const categories = [
    { id: 1, category: 'beauty' },
    { id: 2, category: 'beauty' },
    { id: 7, category: 'fragrances' },
  ];

  for (const { id, category } of categories) {
    test(`GET /products/${id} has category "${category}"`, async ({ productsApi }) => {
      const response = await productsApi.getById(id);
      expectOkJson(response);

      const product = (await response.json()) as Product;
      expect(product.id).toBe(id);
      expect(product.category).toBe(category);
      expect(product.title).toMatch(/\S/);
    });
  }

  test('GET /products/999999 returns 404', async ({ productsApi }) => {
    const response = await productsApi.getById(999999);

    expect(response.status()).toBe(404);
  });

  test('GET /products?limit=5&skip=10 respects the paging parameters', async ({ productsApi }) => {
    const response = await productsApi.getPage(5, 10);
    expectOkJson(response);

    const page = (await response.json()) as ProductList;
    expect(page.limit).toBe(5);
    expect(page.skip).toBe(10);
    expect(page.products).toHaveLength(5);
    expect(page.total).toBeGreaterThan(5);
  });

  test('GET /products/search?q=phone returns matching products', async ({ productsApi }) => {
    const response = await productsApi.search('phone');
    expectOkJson(response);

    const result = (await response.json()) as ProductList;
    expect(result.products.length).toBeGreaterThan(0);
    expect(result.total).toBeGreaterThan(0);
    for (const product of result.products) {
      expect(product.title).toMatch(/\S/);
    }
  });
});
