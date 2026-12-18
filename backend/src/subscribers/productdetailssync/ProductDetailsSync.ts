import type { SubscriberArgs, SubscriberConfig } from '@medusajs/framework'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import { PRODUCT_DETAILS_MODULE } from '../../modules/product-details'
import type ProductDetailsModuleService from '../../modules/product-details/service'

export const UNCATEGORISED = 'UNCATEGORISED'

const NO_ENRICHMENT = {
  allergens: null,
  may_contain: null,
  ingredients: null,
  nutrition: null,
  enrichment_source: null,
  enriched_at: null,
}

type ProductForDetails = {
  id: string
  handle?: string | null
  metadata?: Record<string, unknown> | null
  product_details?: { id: string; ean_barcode?: string | null } | null
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null)

export const detailsFromImport = (product: ProductForDetails) => {
  const metadata = product.metadata ?? {}
  const nomisCategory = text(metadata.selectionCategory)
  return {
    ic_code: text(product.handle),
    ean_barcode: text(metadata.eanBarcode),
    selection_category: nomisCategory?.toUpperCase() ?? UNCATEGORISED,
  }
}

export default async function ProductDetailsSync({ event: { data }, container }: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const productDetailsService: ProductDetailsModuleService = container.resolve(PRODUCT_DETAILS_MODULE)

  const {
    data: [product],
  } = (await query.graph({
    entity: 'product',
    fields: ['id', 'handle', 'metadata', 'product_details.id', 'product_details.ean_barcode'],
    filters: { id: data.id },
  })) as { data: ProductForDetails[] }

  if (!product) {
    logger.warn(`Product ${data.id} not found, so its details were not saved`)
    return
  }

  const details = detailsFromImport(product)
  const existing = product.product_details

  if (existing) {
    const enrichmentReset = existing.ean_barcode !== details.ean_barcode ? NO_ENRICHMENT : {}
    await productDetailsService.updateProductDetails({ id: existing.id, ...details, ...enrichmentReset })
    return
  }

  const created = await productDetailsService.createProductDetails(details)
  await link.create({
    [Modules.PRODUCT]: { product_id: product.id },
    [PRODUCT_DETAILS_MODULE]: { product_details_id: created.id },
  })
}

export const config: SubscriberConfig = {
  event: ['product.created', 'product.updated'],
}
