import type {
    MedusaRequest,
    MedusaResponse,
} from '@medusajs/framework/http'

import {
    ContainerRegistrationKeys,
    QueryContext,
} from '@medusajs/framework/utils'

type CalculatedPrice = {
    calculated_amount: number
    currency_code: string
}

type VariantWithCalculatedPrice = {
    id: string
    calculated_price?: CalculatedPrice | null
}

export async function GET(
    req: MedusaRequest,
    res: MedusaResponse
) {
    const { id: productId } = req.params
    const prisonId = req.query.prisonId

    if (typeof prisonId !== 'string' || !prisonId) {
        return res.status(400).json({
            message: 'prisonId is required',
        })
    }

    const query = req.scope.resolve(
        ContainerRegistrationKeys.QUERY
    )

    try {
        // Find the region associated with the prison
        const {data: regions} = await query.graph({
            entity: 'region',
            fields: ['id', 'currency_code', 'metadata'],
        })

        const region = regions.find(
            r => r?.metadata?.prison_code === prisonId
        )

        if (!region) {
            return res.status(404).json({
                message: `Region not found for prison ${prisonId}`,
            })
        }

        // Fetch product and calculate price using prison region
        const {data: products} = await query.graph({
            entity: 'product',

            fields: [
                'id',
                'title',
                'description',
                'thumbnail',
                'product_details.*',
                'variants.id',
                'variants.calculated_price.*',
            ],

            filters: {
                id: productId,
            },

            context: {
                variants: {
                    calculated_price: QueryContext({
                        region_id: region.id,
                        currency_code: region.currency_code,
                    })
                },
            },
        })

        const product = products[0]

        if (!product) {
            return res.status(404).json({
                message: 'Product not found',
            })
        }
        const variant = product.variants?.[0] as
            | VariantWithCalculatedPrice
            | undefined
        const details = product.product_details

        return res.json({
            id: product.id,
            title: product.title,
            description: product.description ?? null,
            thumbnail: product.thumbnail ?? null,
            variantId: variant?.id ?? null,
            price: variant?.calculated_price?.calculated_amount ?? null,
            currencyCode: variant?.calculated_price?.currency_code ?? region.currency_code,
            selectionCategory: details?.selection_category ?? null,
            allergens: details?.allergens ?? null,
            may_contain: details?.may_contain ?? null,
            nutrition: details?.nutrition ?? null,
            ingredients: details?.ingredients ?? null,
        })
    } catch (error) {
        return res.status(500).json({
            status: 500,
            errorCode: 'GET_PRODUCT_DETAILS_FAILED',
            userMessage: 'Failed to retrieve product details',
            developerMessage: (error as Error).message,
        })
    }
}