import { MedusaRequest, MedusaResponse } from '@medusajs/framework'
import {ContainerRegistrationKeys, Modules, QueryContext} from '@medusajs/framework/utils'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 800
export const UNCATEGORISED = 'UNCATEGORISED'

interface CalculatedPrice {
    calculated_amount?: number | null
    original_amount?: number | null
    currency_code?: string | null
    is_calculated_price_price_list?: boolean
    calculated_price?: { price_list_id?: string | null } | null
}

interface ProductQueryResult {
    id: string
    title: string
    subtitle?: string | null
    description?: string | null
    handle: string
    thumbnail?: string | null
    metadata?: Record<string, unknown> | null
    variants?: {
        id: string
        title: string
        sku?: string | null
        calculated_price?: CalculatedPrice | null
    }[]
}

interface ProductSummary {
    id: string
    title: string
    metadata?: Record<string, unknown> | null
}

const toInt = (value: unknown, fallback: number) => {
    const parsed = Number.parseInt(String(value ?? ''), 10)
    return Number.isNaN(parsed) || parsed < 0 ? fallback : parsed
}

/**
 * selectionCategory lives in product.metadata (set by the national product upload).
 * Normalised to trimmed upper case so "Supplements" and "SUPPLEMENTS" are one category.
 */
export const getSelectionCategory = (metadata?: Record<string, unknown> | null): string => {
    const value = metadata?.selectionCategory
    if (typeof value !== 'string' || value.trim() === '') return UNCATEGORISED
    return value.trim().toUpperCase()
}

/** Alphabetical, with UNCATEGORISED always last. */
const compareCategories = (a: string, b: string) => {
    if (a === UNCATEGORISED) return 1
    if (b === UNCATEGORISED) return -1
    return a.localeCompare(b)
}

const notFound = (res: MedusaResponse, prisonId: string, what: string) =>
    res.status(404).json({
        status: 404,
        errorCode: 'PRISON_NOT_CONFIGURED',
        userMessage: `Prison ${prisonId} is not fully configured`,
        developerMessage: `No ${what} found for prison ${prisonId}`,
    })


/**
 * @openapi
 * /internal/canteen/products/{id}/prison-products:
 *   get:
 *     operationId: getPrisonProducts
 *     summary: Get a draft order and its items
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         example: order_01M7AM87CYVP7V81VYQ1K1D7R1
 *     responses:
 *       200:
 *         description: Draft order successfully retrieved
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/GetDraftOrderResponse'
 *       404:
 *         description: Draft order not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Failed to get draft order
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

    const prisonId = req.params.id.toUpperCase()
    const limit = Math.min(toInt(req.query.limit, DEFAULT_LIMIT), MAX_LIMIT)
    const offset = toInt(req.query.offset, 0)
    const category =
        typeof req.query.category === 'string' && req.query.category.trim() !== ''
            ? req.query.category.trim().toUpperCase()
            : undefined

    try {
        // 1. Region for the prison (few regions, and metadata isn't reliably filterable, so filter in memory)
        const { data: regions } = await query.graph({
            entity: 'region',
            fields: ['id', 'currency_code', 'metadata'],
        })
        const region = regions.find(r => r?.metadata?.prison_code === prisonId)
        if (!region) return notFound(res, prisonId, 'region')

        // 2. Sales channel for the prison
        const { data: salesChannels } = await query.graph({
            entity: 'sales_channel',
            fields: ['id'],
            filters: { name: prisonId },
        })
        const salesChannel = salesChannels[0]
        if (!salesChannel) return notFound(res, prisonId, 'sales channel')

        // 3. Product ids in the prison's sales channel (same approach as Medusa's own store route,
        //    which resolves sales channel filters through the product<->sales_channel link table)
        const { data: links } = await query.graph({
            entity: 'product_sales_channel',
            fields: ['product_id'],
            filters: { sales_channel_id: salesChannel.id },
        })
        const linkedProductIds = links.map(link => link.product_id as string)

        // 4. Lightweight pass over every prison product to build the category list and apply the
        //    category filter. Done in memory because metadata (JSON) isn't reliably filterable via query.graph.
        const summaries: ProductSummary[] =
            linkedProductIds.length === 0
                ? []
                : ((
                    await query.graph({
                        entity: 'product',
                        fields: ['id', 'title', 'metadata'],
                        filters: { id: linkedProductIds, status: 'published' },
                    })
                ).data as unknown as ProductSummary[])

        const categoryCounts = new Map<string, number>()
        summaries.forEach(p => {
            const c = getSelectionCategory(p.metadata)
            categoryCounts.set(c, (categoryCounts.get(c) ?? 0) + 1)
        })
        const categories = [...categoryCounts.keys()]
            .sort(compareCategories)
            .map(name => ({ name, count: categoryCounts.get(name)! }))

        const matching = summaries
            .filter(p => !category || getSelectionCategory(p.metadata) === category)
            .sort((a, b) => a.title.localeCompare(b.title))
        const pageIds = matching.slice(offset, offset + limit).map(p => p.id)

        const body = {
            prison: prisonId,
            region_id: region.id,
            sales_channel_id: salesChannel.id,
            category: category ?? null,
            categories,
            count: matching.length,
            limit,
            offset,
        }

        if (pageIds.length === 0) {
            return res.status(200).json({ ...body, products: [] })
        }

        // 5. Full details for this page only, with variant prices calculated in the prison's region
        const { data: products } = await query.graph({
            entity: 'product',
            fields: [
                'id',
                'title',
                'subtitle',
                'description',
                'handle',
                'thumbnail',
                'metadata',
                'variants.id',
                'variants.title',
                'variants.sku',
                'variants.calculated_price.*',
            ],
            filters: { id: pageIds },
            context: {
                variants: {
                    calculated_price: QueryContext({
                        region_id: region.id,
                        currency_code: region.currency_code,
                    }),
                },
            },
        })

        // keep the title ordering decided above
        const byId = new Map((products as unknown as ProductQueryResult[]).map(p => [p.id, p]))
        const ordered = pageIds.map(id => byId.get(id)).filter((p): p is ProductQueryResult => !!p)

        return res.status(200).json({
            ...body,
            products: ordered.map(p => {
                // The national product import creates exactly one "Default" variant per product,
                // so its fields are flattened onto the product for the UI.
                const variant = p.variants?.[0]
                const price = variant?.calculated_price
                return {
                    id: p.id,
                    title: p.title,
                    subtitle: p.subtitle,
                    description: p.description,
                    thumbnail: p.thumbnail,
                    selectionCategory: getSelectionCategory(p.metadata),
                    variantId: variant?.id ?? null,
                    sku: variant?.sku ?? null,
                    price: price?.calculated_amount ?? null,
                    currencyCode: price?.currency_code ?? region.currency_code,
                    isPrisonPrice: price?.is_calculated_price_price_list ?? false,
                    priceListId: price?.calculated_price?.price_list_id ?? null,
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