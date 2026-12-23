import { describe, expect, it, vi } from 'vitest'
import {
  createCategory,
  createProduct,
  getCatalogProduct,
  listCatalogProducts,
  listCategories,
  listProductAudit,
  transitionProduct,
  updateCategory,
  updateProduct,
} from '@/features/catalog/api'
import { catalogKeys } from '@/features/catalog/queries'
import { fetched } from '@/test/api-mock'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(() => Promise.resolve(undefined)),
}))

const PRODUCTS = '/product/v1/protected/products'
const CATEGORIES = '/product/v1/protected/categories'

describe('catalog api', () => {
  it('reads products, one product and its audit trail', () => {
    void listCatalogProducts({ page: 1, page_size: 20, status: 'DRAFT' })
    void getCatalogProduct('p1')
    void listProductAudit('p1')
    expect(fetched().mock.calls).toEqual([
      [PRODUCTS, { query: { page: 1, page_size: 20, status: 'DRAFT' }, signal: undefined }],
      [`${PRODUCTS}/p1`, { signal: undefined }],
      [`${PRODUCTS}/p1/audit`, { signal: undefined }],
    ])
    expect(catalogKeys.all).toEqual(['catalog'])
  })

  it('creates and updates a product with its version', () => {
    void createProduct({ name: 'Lamp', price: 10 })
    void updateProduct('p1', { name: 'Lamp', price: 12, version: 3, reason: 'typo' })
    expect(fetched().mock.calls).toEqual([
      [PRODUCTS, { method: 'POST', body: { name: 'Lamp', price: 10 } }],
      [`${PRODUCTS}/p1`, { method: 'PUT', body: { name: 'Lamp', price: 12, version: 3, reason: 'typo' } }],
    ])
  })

  it('moves the lifecycle, sending a body only with a reason', () => {
    void transitionProduct('p1', 'archive', 'discontinued')
    void transitionProduct('p1', 'publish')
    expect(fetched().mock.calls).toEqual([
      [`${PRODUCTS}/p1/archive`, { method: 'POST', body: { reason: 'discontinued' } }],
      [`${PRODUCTS}/p1/publish`, { method: 'POST', body: undefined }],
    ])
  })

  it('lists, creates and renames categories', () => {
    void listCategories({ page: 1, page_size: 50 })
    void createCategory({ name: 'Lamps' })
    void updateCategory(4, { name: 'Lights', description: 'd' })
    expect(fetched().mock.calls).toEqual([
      [CATEGORIES, { query: { page: 1, page_size: 50 }, signal: undefined }],
      [CATEGORIES, { method: 'POST', body: { name: 'Lamps' } }],
      [`${CATEGORIES}/4`, { method: 'PUT', body: { name: 'Lights', description: 'd' } }],
    ])
  })
})
