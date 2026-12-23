// TODO: Remove once the Brandbank integration is live; seeds dummy product details in the meantime.

import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

const PRODUCT_DETAILS_MODULE = "productDetails"
const BATCH_SIZE = 100

const FOOD_CATEGORIES = new Set([
    "BAKERY & CAKE", "BISCUITS", "CHILLED", "CONFECTIONERY - BAGS",
    "CONFECTIONERY - BLOCK", "CONFECTIONERY - COUNTLINE", "CONFECTIONERY - MULTIPACK",
    "CONFECTIONERY - SNACKING", "CRISPS", "EGGS", "FRUIT & VEGETABLES",
    "GROCERIES - BREAKFAST CEREALS", "GROCERIES - COOKING INGREDIENTS",
    "GROCERIES - DESSERTS", "GROCERIES - GRAVY & STUFFING", "GROCERIES - HOMEBAKING",
    "GROCERIES - INSTANT SNACKS & MEALS", "GROCERIES - PRESERVES & SPREAD",
    "GROCERIES - RICE & NOODLES & PASTA", "GROCERIES - SALT, HERBS & SPICES",
    "GROCERIES - SOUPS", "GROCERIES - SUGAR & SYRUP", "GROCERIES - TINNED FISH",
    "GROCERIES - TINNED FRUIT", "GROCERIES - TINNED MEATS & OTHERS",
    "GROCERIES - TINNED MILK", "GROCERIES - TINNED VEGETABLES",
    "GROCERIES -PICKLES, SAUCES & CONDIMENTS", "HEALTHIER SNACKING", "NUTS", "SNACKS",
])

const DRINK_CATEGORIES = new Set([
    "HOT DRINK - OTHERS", "HOT DRINKS - COFFEE", "HOT DRINKS - TEA",
    "SOFT DRINKS - DILUTABLES", "SOFT DRINKS - FIZZY OTHERS",
    "SOFT DRINKS - FIZZY PETS", "SOFT DRINKS - JUICE DRINKS",
    "SOFT DRINKS - SPORTS,ENERGY & HEALTH", "SOFT DRINKS - WATER",
])

const ALL_TARGET_CATEGORIES = [...FOOD_CATEGORIES, ...DRINK_CATEGORIES]

type DummyProductData = {
    allergens: string[]
    may_contain: string[]
    nutrition: {
        columnHeaders: string[]
        rowData: { nutrient: string; values: string[] }[]
    }
    ingredients: string[]
}

type UpdatePayload = DummyProductData & {
    id: string
    enrichment_source: "DUMMY"
}

const DUMMY_FOOD_DATA: DummyProductData[] = [
    {
        allergens: ["Milk", "Wheat"],
        may_contain: ["Soy"],
        nutrition: {
            columnHeaders: ["Per 150g"],
            rowData: [
                { nutrient: "Energy", values: ["450kJ"] },
                { nutrient: "Fat", values: ["12g"] },
                { nutrient: "of which saturates", values: ["4g"] },
                { nutrient: "Carbohydrate", values: ["30g"] },
                { nutrient: "of which sugars", values: ["10g"] },
                { nutrient: "Protein", values: ["5g"] },
                { nutrient: "Salt", values: ["0.5g"] },
            ],
        },
        ingredients: ["Wholemeal wheat flour, Milk, water, yeast, salt, sunflower oil"],
    },
    {
        allergens: ["Soy"],
        may_contain: ["Milk"],
        nutrition: {
            columnHeaders: ["Per 100g"],
            rowData: [
                { nutrient: "Energy", values: ["650kJ"] },
                { nutrient: "Fat", values: ["8g"] },
                { nutrient: "of which saturates", values: ["2g"] },
                { nutrient: "Carbohydrate", values: ["45g"] },
                { nutrient: "of which sugars", values: ["15g"] },
                { nutrient: "Protein", values: ["10g"] },
                { nutrient: "Salt", values: ["0.01g"] },
            ],
        },
        ingredients: ["Wholemeal wheat flour, Soy, Milk, water, yeast, salt, sunflower oil"],
    },
    {
        allergens: ["Peanuts"],
        may_contain: ["Wheat"],
        nutrition: {
            columnHeaders: ["Per 100g"],
            rowData: [
                { nutrient: "Energy", values: ["180kJ"] },
                { nutrient: "Fat", values: ["1g"] },
                { nutrient: "of which saturates", values: ["0.8g"] },
                { nutrient: "Carbohydrate", values: ["10g"] },
                { nutrient: "of which sugars", values: ["9g"] },
                { nutrient: "Protein", values: ["9g"] },
                { nutrient: "Salt", values: ["0.01g"] },
            ],
        },
        ingredients: ["Wholemeal wheat flour, peanuts, water, yeast, salt, sunflower oil"],
    },
]

const DUMMY_DRINK_DATA: DummyProductData = {
    allergens: [],
    may_contain: [],
    nutrition: {
        columnHeaders: ["Per 100ml"],
        rowData: [
            { nutrient: "Energy", values: ["180kJ / 42kcal"] },
            { nutrient: "Fat", values: ["0g"] },
            { nutrient: "of which saturates", values: ["0g"] },
            { nutrient: "Carbohydrate", values: ["10.6g"] },
            { nutrient: "of which sugars", values: ["10.6g"] },
            { nutrient: "Protein", values: ["0g"] },
            { nutrient: "Salt", values: ["0.01g"] },
        ],
    },
    ingredients: [
        "Carbonated Water, Sugar, Citric Acid, Natural Flavourings, Preservative (Potassium Sorbate), Colour (Caramel).",
    ],
}

function getDummyPayload(category: string | null | undefined, foodIndex: number) {
    const normalized = category?.trim().toUpperCase()
    if (!normalized) return null

    if (FOOD_CATEGORIES.has(normalized)) {
        return { isFood: true, data: DUMMY_FOOD_DATA[foodIndex % DUMMY_FOOD_DATA.length] }
    }
    if (DRINK_CATEGORIES.has(normalized)) {
        return { isFood: false, data: DUMMY_DRINK_DATA }
    }
    return null
}

export default async function seedProductDetails({ container }: ExecArgs): Promise<void> {
    const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const productDetailsService = container.resolve(PRODUCT_DETAILS_MODULE)

    logger.info("Starting Product Details enrichment seed")

    let skip = 0
    let foodIndex = 0
    let updatedCount = 0
    let failedBatches = 0

    while (true) {
        const { data: records } = await query.graph({
            entity: "product_details",
            fields: ["id", "selection_category"],
            filters: {
                deleted_at: null,
                $or: [{ enrichment_source: null }, { enrichment_source: "DUMMY" }],
                selection_category: ALL_TARGET_CATEGORIES,
            },
            pagination: { skip, take: BATCH_SIZE },
        })

        if (!records.length) break

        const payloads: UpdatePayload[] = []

        for (const record of records) {
            const match = getDummyPayload(record.selection_category, foodIndex)
            if (!match) continue

            if (match.isFood) foodIndex++

            payloads.push({
                id: record.id,
                ...match.data,
                enrichment_source: "DUMMY",
            })
        }

        if (payloads.length > 0) {
            try {
                await productDetailsService.updateProductDetails(payloads)
                updatedCount += payloads.length
            } catch (error) {
                failedBatches++
                logger.error(`Failed to update batch at offset ${skip}: ${String(error)}`)
            }
        }

        skip += records.length
        if (records.length < BATCH_SIZE) break
    }

    logger.info(`Enrichment complete — Updated: ${updatedCount}, Failed batches: ${failedBatches}`)

    if (failedBatches > 0) {
        throw new Error(`Product Details seeding failed for ${failedBatches} batch(es)`)
    }
}
