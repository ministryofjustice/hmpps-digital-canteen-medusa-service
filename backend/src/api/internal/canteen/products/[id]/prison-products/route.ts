import { MedusaRequest, MedusaResponse } from '@medusajs/framework'
import { ContainerRegistrationKeys, QueryContext } from '@medusajs/framework/utils'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
export const UNCATEGORISED = 'UNCATEGORISED'

interface ProductDetails {
  selection_category?: string | null
  allergens?: string[] | null
}

interface Product {
  id: string
  title: string
  description?: string | null
  thumbnail?: string | null
  product_details?: ProductDetails | null
  variants?: {
    id: string
    calculated_price?: { calculated_amount?: number | null; currency_code?: string | null } | null
  }[]
}

const toInt = (value: unknown, fallback: number): number => {
  const number = Number.parseInt(String(value), 10)
  if (Number.isNaN(number) || number < 0) return fallback
  return number
}

export const getSelectionCategory = (details?: ProductDetails | null): string => {
  const category = details?.selection_category
  if (typeof category !== 'string' || category.trim() === '') return UNCATEGORISED
  return category.trim().toUpperCase()
}

/**
 * @openapi
 * /internal/canteen/products/{id}/prison-products:
 *   get:
 *     operationId: getPrisonProducts
 *     summary: Get a page of a prison's products, with the prison's prices
 *     description: >
 *       Returns the published products in the prison's sales channel, sorted by title, with prices calculated in the
 *       prison's region, so the prison's price list prices apply. Every category of the prison's products is returned,
 *       whichever category is requested, to drive the category navigation.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The prison's code, in any case
 *         schema:
 *           type: string
 *         example: CKI
 *       - in: query
 *         name: category
 *         required: false
 *         description: Only return products in this selection category, in any case. UNCATEGORISED returns products with none
 *         schema:
 *           type: string
 *         example: BATTERIES
 *       - in: query
 *         name: limit
 *         required: false
 *         description: The most products to return, up to 50
 *         schema:
 *           type: integer
 *           minimum: 0
 *           maximum: 50
 *           default: 20
 *       - in: query
 *         name: offset
 *         required: false
 *         description: How many products to skip, for paging
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *     responses:
 *       200:
 *         description: The page of products, with the prison's categories
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/GetPrisonProductsResponse'
 *       404:
 *         description: The prison has no region or sales channel set up
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Failed to get the prison's products
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  // Read the prison, paging and category from the request
  const prisonId = req.params.id.toUpperCase()
  const limit = Math.min(toInt(req.query.limit, DEFAULT_LIMIT), MAX_LIMIT)
  const offset = toInt(req.query.offset, 0)
  let category: string | undefined
  if (typeof req.query.category === 'string' && req.query.category.trim() !== '') {
    category = req.query.category.trim().toUpperCase()
  }

  try {
    // Find the prison's region, which sets its prices
    const { data: regions } = await query.graph({
      entity: 'region',
      fields: ['id', 'currency_code', 'metadata'],
    })
    const region = regions.find(r => r?.metadata?.prison_code === prisonId)
    if (!region)
      return res.status(404).json({
        status: 404,
        errorCode: 'PRISON_NOT_CONFIGURED',
        userMessage: `Prison ${prisonId} is not fully configured`,
        developerMessage: `No region found for prison ${prisonId}`,
      })

    // Find the prison's sales channel, which holds its products
    const { data: salesChannels } = await query.graph({
      entity: 'sales_channel',
      fields: ['id'],
      filters: { name: prisonId },
    })
    const salesChannel = salesChannels[0]
    if (!salesChannel)
      return res.status(404).json({
        status: 404,
        errorCode: 'PRISON_NOT_CONFIGURED',
        userMessage: `Prison ${prisonId} is not fully configured`,
        developerMessage: `No sales channel found for prison ${prisonId}`,
      })

    // Get the ids of the products in the prison's sales channel
    const { data: links } = await query.graph({
      entity: 'product_sales_channel',
      fields: ['product_id'],
      filters: { sales_channel_id: salesChannel.id },
    })
    const productIds = links.map(link => link.product_id as string)

    // Get the title and category of every published product in the prison
    let allProducts: Product[] = []
    if (productIds.length > 0) {
      const { data } = await query.graph({
        entity: 'product',
        fields: ['id', 'title', 'product_details.selection_category'],
        filters: { id: productIds, status: 'published' },
      })
      allProducts = data as unknown as Product[]
    }

    // Count the products in each category, from every product
    const counts: Record<string, number> = {}
    allProducts.forEach(product => {
      const name = getSelectionCategory(product.product_details)
      counts[name] = (counts[name] ?? 0) + 1
    })
    const categories = Object.keys(counts)
      .sort()
      .map(name => ({ name, count: counts[name] }))

    const matching = allProducts
      .filter(product => !category || getSelectionCategory(product.product_details) === category)
      .sort((a, b) => a.title.localeCompare(b.title))
    const pageIds = matching.slice(offset, offset + limit).map(product => product.id)

    // Get the page's products with their details, and their prices calculated in the prison's region.
    let pageProducts: Product[] = []
    if (pageIds.length > 0) {
      const { data } = await query.graph({
        entity: 'product',
        fields: [
          'id',
          'title',
          'description',
          'thumbnail',
          'product_details.selection_category',
          'product_details.allergens',
          'variants.id',
          'variants.calculated_price.*',
        ],
        filters: { id: pageIds },
        context: {
          variants: {
            calculated_price: QueryContext({ region_id: region.id, currency_code: region.currency_code }),
          },
        },
      })
      pageProducts = (data as unknown as Product[]).sort((a, b) => a.title.localeCompare(b.title))
    }

    return res.status(200).json({
      prison: prisonId,
      region_id: region.id,
      sales_channel_id: salesChannel.id,
      category: category ?? null,
      categories,
      count: matching.length,
      limit,
      offset,
      products: pageProducts.map(product => {
        const variant = product.variants?.[0]
        return {
          id: product.id,
          title: product.title,
          description: product.description ?? null,
          thumbnail: product.thumbnail ?? null,
          selectionCategory: getSelectionCategory(product.product_details),
          allergens: product.product_details?.allergens ?? null,
          variantId: variant?.id ?? null,
          price: variant?.calculated_price?.calculated_amount ?? null,
          currencyCode: variant?.calculated_price?.currency_code ?? region.currency_code,
        }
      }),
    })
  } catch (error) {
    return res.status(500).json({
      status: 500,
      errorCode: 'GET_PRISON_PRODUCTS_FAILED',
      userMessage: 'Failed to retrieve prison products',
      developerMessage: (error as Error).message,
    })
  }
}
