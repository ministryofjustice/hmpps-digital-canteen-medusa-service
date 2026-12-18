import { SubscriberArgs } from '@medusajs/framework'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import ProductDetailsSync, { config, detailsFromImport } from '../ProductDetailsSync'
import { PRODUCT_DETAILS_MODULE } from '../../../modules/product-details'

const NO_ENRICHMENT = {
  allergens: null,
  may_contain: null,
  ingredients: null,
  nutrition: null,
  enrichment_source: null,
  enriched_at: null,
}

const importedProduct = {
  id: 'prod_1',
  handle: '275133',
  metadata: { icCode: '275133', eanBarcode: '5014721155357', selectionCategory: 'Stamps' },
}

const importedDetails = { ic_code: '275133', ean_barcode: '5014721155357', selection_category: 'STAMPS' }

const runSubscriber = async (product: Record<string, unknown> | undefined) => {
  const logger = { warn: jest.fn() }
  const query = { graph: jest.fn().mockResolvedValue({ data: product ? [product] : [] }) }
  const link = { create: jest.fn() }
  const productDetailsService = {
    createProductDetails: jest.fn().mockResolvedValue({ id: 'pdet_new' }),
    updateProductDetails: jest.fn(),
  }
  const services: Record<string, unknown> = {
    [ContainerRegistrationKeys.LOGGER]: logger,
    [ContainerRegistrationKeys.QUERY]: query,
    [ContainerRegistrationKeys.LINK]: link,
    [PRODUCT_DETAILS_MODULE]: productDetailsService,
  }
  const container = { resolve: (key: string) => services[key] }

  await ProductDetailsSync({
    event: { data: { id: 'prod_1' } },
    container,
  } as unknown as SubscriberArgs<{ id: string }>)

  return { logger, query, link, productDetailsService }
}

describe('ProductDetailsSync', () => {
  it('runs when a product is created or updated', () => {
    expect(config.event).toEqual(['product.created', 'product.updated'])
  })

  it('looks up the product with its current details', async () => {
    const { query } = await runSubscriber(importedProduct)

    expect(query.graph).toHaveBeenCalledWith({
      entity: 'product',
      fields: ['id', 'handle', 'metadata', 'product_details.id', 'product_details.ean_barcode'],
      filters: { id: 'prod_1' },
    })
  })

  it('creates product details for a new product and links them to it', async () => {
    const { productDetailsService, link } = await runSubscriber(importedProduct)

    expect(productDetailsService.createProductDetails).toHaveBeenCalledWith(importedDetails)
    expect(link.create).toHaveBeenCalledWith({
      [Modules.PRODUCT]: { product_id: 'prod_1' },
      [PRODUCT_DETAILS_MODULE]: { product_details_id: 'pdet_new' },
    })
    expect(productDetailsService.updateProductDetails).not.toHaveBeenCalled()
  })

  it('updates existing details, keeping enrichment, when the barcode is the same', async () => {
    const { productDetailsService, link } = await runSubscriber({
      ...importedProduct,
      product_details: { id: 'pdet_1', ean_barcode: '5014721155357' },
    })

    expect(productDetailsService.updateProductDetails).toHaveBeenCalledWith({ id: 'pdet_1', ...importedDetails })
    expect(productDetailsService.createProductDetails).not.toHaveBeenCalled()
    expect(link.create).not.toHaveBeenCalled()
  })

  it('clears enrichment when the barcode has changed', async () => {
    const { productDetailsService } = await runSubscriber({
      ...importedProduct,
      product_details: { id: 'pdet_1', ean_barcode: '9999999999999' },
    })

    expect(productDetailsService.updateProductDetails).toHaveBeenCalledWith({
      id: 'pdet_1',
      ...importedDetails,
      ...NO_ENRICHMENT,
    })
  })

  it('does not link details when creation fails', async () => {
    const logger = { warn: jest.fn() }
    const link = { create: jest.fn() }
    const services: Record<string, unknown> = {
      [ContainerRegistrationKeys.LOGGER]: logger,
      [ContainerRegistrationKeys.QUERY]: { graph: jest.fn().mockResolvedValue({ data: [importedProduct] }) },
      [ContainerRegistrationKeys.LINK]: link,
      [PRODUCT_DETAILS_MODULE]: { createProductDetails: jest.fn().mockRejectedValue(new Error('db down')) },
    }

    await expect(
      ProductDetailsSync({
        event: { data: { id: 'prod_1' } },
        container: { resolve: (key: string) => services[key] },
      } as unknown as SubscriberArgs<{ id: string }>),
    ).rejects.toThrow('db down')
    expect(link.create).not.toHaveBeenCalled()
  })
})

describe('detailsFromImport', () => {
  it('takes the details from the product metadata, with the category in upper case', () => {
    expect(detailsFromImport(importedProduct)).toEqual(importedDetails)
  })

  it('trims the metadata', () => {
    expect(
      detailsFromImport({
        id: 'prod_1',
        handle: '275133',
        metadata: { eanBarcode: ' 5014721155357 ', selectionCategory: ' Stamps ' },
      }),
    ).toEqual(importedDetails)
  })
})
