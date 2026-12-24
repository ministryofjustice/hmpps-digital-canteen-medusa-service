import { Module } from '@medusajs/framework/utils'
import ProductDetailsModuleService from './service'

// camelCase, not 'product-details': Medusa uses the module name in link table and class names
export const PRODUCT_DETAILS_MODULE = 'productDetails'

export default Module(PRODUCT_DETAILS_MODULE, {
  service: ProductDetailsModuleService,
})
