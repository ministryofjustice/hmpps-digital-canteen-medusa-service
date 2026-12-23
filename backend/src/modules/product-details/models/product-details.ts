import { model } from '@medusajs/framework/utils'

const ProductDetails = model
  .define('product_details', {
    id: model.id({ prefix: 'pdet' }).primaryKey(),
    ean_barcode: model.text().nullable(),
    ic_code: model.text().nullable(),
    selection_category: model.text().default('UNCATEGORISED'),
    allergens: model.array().nullable(),
    may_contain: model.array().nullable(),
    nutrition: model.json().nullable(),
    ingredients: model.array().nullable(),
    enrichment_source: model.text().nullable(),
    enriched_at: model.dateTime().nullable(),
  })
  .indexes([{ on: ['ean_barcode'] }, { on: ['selection_category'] }])

export default ProductDetails
