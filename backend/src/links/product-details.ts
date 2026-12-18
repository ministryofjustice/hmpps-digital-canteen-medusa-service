import { defineLink } from '@medusajs/framework/utils'
import ProductModule from '@medusajs/medusa/product'
import ProductDetailsModule from '../modules/product-details'

// Deleting a product deletes its details
export default defineLink(ProductModule.linkable.product, {
  linkable: ProductDetailsModule.linkable.productDetails,
  deleteCascade: true,
})
