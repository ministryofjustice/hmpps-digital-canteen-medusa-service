import fs from 'fs'
import swaggerJsdoc from 'swagger-jsdoc'

const spec = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Medusa API',
      description: 'Medusa API specifications',
      version: '1.0.0',
      contact: {
        name: 'HMPPS Digital Studio',
        email: 'feedback@digital.justice.gov.uk',
      },
    },
    components: {
      schemas: {
        CreateMedusaUserRequest: {
          type: 'object',
          required: ['data'],
          properties: {
            data: {
              $ref: '#/components/schemas/CreateMedusaUserData',
            },
          },
        },
        CreateMedusaUserData: {
          type: 'object',
          required: ['prisonId', 'offenderNo'],
          properties: {
            prisonId: { type: 'string', description: 'The prison identifier', example: 'MDI' },
            offenderNo: { type: 'string', description: "The prisoner's offender number", example: 'A1234BC' },
          },
        },
        GetBasketRequest: {
          type: 'object',
          required: ['data'],
          properties: {
            data: {
              $ref: '#/components/schemas/GetBasketRequestData',
            },
          },
        },
        GetBasketRequestData: {
          type: 'object',
          required: ['offenderNo'],
          properties: {
            offenderNo: { type: 'string', description: "The prisoner's offender number", example: 'A1234BC' },
            cartId: {
              type: 'string',
              description: 'ID of medusa cart, if already created',
              example: 'cart_01M6EJSR29XNFFAFPVMJZPQZ2W',
            },
          },
        },
        GetBasketResponse: {
          type: 'object',
          properties: {
            cartId: { type: 'string', description: 'ID of medusa cart', example: 'cart_01M6GHP256ZVB7N9MVKTNBG73A' },
            items: { type: 'array', items: { $ref: '#/components/schemas/BasketLineItem' } },
            itemCount: { type: 'number', description: 'Total quantity of all items', example: 5 },
            allItemsTotal: { type: 'number', description: 'Total value of all items in basket', example: 50 },
            draftOrderId: { type: 'string', description: 'Draft order Id, if a draft order exists', example: '123' },
          },
        },
        BasketLineItem: {
          type: 'object',
          properties: {
            lineItemId: {
              type: 'string',
              description: 'The medusa line item ID',
              example: 'cali_01M6GHP27VFW7096R5AQ0G5EHT',
            },
            variantId: {
              type: 'string',
              description: 'The medusa product variant ID',
              example: 'variant_01M6E4F0KWV67V7JV3TN7DMAM7',
            },
            title: { type: 'string', description: 'Product title', example: 'Mars Bar' },
            quantity: { type: 'integer', description: 'Quantity in cart', example: 3 },
            unitPrice: { type: 'number', description: 'Price per item', example: 85 },
            lineTotal: { type: 'number', description: 'Overall item price', example: 255 },
          },
        },
        AddLineItemsRequest: {
          type: 'object',
          required: ['data'],
          properties: {
            data: {
              $ref: '#/components/schemas/AddLineItemsRequestData',
            },
          },
        },
        AddLineItemsRequestData: {
          type: 'object',
          required: ['prisonId', 'offenderNo', 'productVariantId'],
          properties: {
            prisonId: { type: 'string', description: 'The prison identifier', example: 'MDI' },
            offenderNo: { type: 'string', description: "The prisoner's offender number", example: 'A1234BC' },
            cartId: { type: 'string', description: 'ID of medusa cart', example: 'cart_01M6EJSR29XNFFAFPVMJZPQZ2W' },
            productVariantId: {
              type: 'string',
              description: 'The variant Id of the product to add to cart',
              example: 'var_1234',
            },
            canteenWindowEnd: {
              type: 'string',
              format: 'datetime',
              description: 'The end date of the current canteen window',
              example: '2024-05-26T14:23:16Z',
            },
          },
        },
        AddLineItemsResponse: {
          type: 'object',
          required: ['cartId'],
          properties: {
            cartId: { type: 'string', description: 'ID of medusa cart', example: 'cart_01M6EJSR29XNFFAFPVMJZPQZ2W' },
          },
        },
        RemoveLineItemsRequest: {
          type: 'object',
          required: ['data'],
          properties: {
            data: {
              $ref: '#/components/schemas/RemoveLineItemsRequestData',
            },
          },
        },
        RemoveLineItemsRequestData: {
          type: 'object',
          required: ['cartId', 'lineItemId', 'quantity'],
          properties: {
            cartId: { type: 'string', description: 'ID of medusa cart', example: 'cart_01M6EJSR29XNFFAFPVMJZPQZ2W' },
            lineItemId: {
              type: 'string',
              description: 'The ID of the line item to remove from the cart',
              example: 'var_1234',
            },
            quantity: {
              type: 'string',
              description: 'The new quantity of the line item, when quantity hits 0, delete item from basket',
              example: 'var_1234',
            },
          },
        },
        RemoveLineItemsResponse: {
          type: 'object',
          required: ['cartId'],
          properties: {
            cartId: { type: 'string', description: 'ID of medusa cart', example: 'cart_01M6EJSR29XNFFAFPVMJZPQZ2W' },
          },
        },
        RemoveBasketRequest: {
          type: 'object',
          required: ['data'],
          properties: {
            data: {
              $ref: '#/components/schemas/RemoveBasketData',
            },
          },
        },
        RemoveBasketData: {
          type: 'object',
          required: ['cartId'],
          properties: {
            cartId: { type: 'string', description: 'ID of medusa cart', example: 'cart_01M6EJSR29XNFFAFPVMJZPQZ2W' },
          },
        },
        CreateDraftOrderRequest: {
          type: 'object',
          required: ['data'],
          properties: {
            data: {
              $ref: '#/components/schemas/CreateDraftOrderRequestData',
            },
          },
        },
        CreateDraftOrderRequestData: {
          type: 'object',
          properties: {
            draftOrderId: {
              type: 'string',
              description: 'The draft order ID, if draft order already exists',
              example: 'ord_123',
            },
          },
        },
        CreateDraftOrderResponse: {
          type: 'object',
          required: ['draftOrderId'],
          properties: {
            draftOrderId: { type: 'string', description: 'The draft order ID', example: 'ord_123' },
          },
        },
        GetDraftOrderResponse: {
          type: 'object',
          required: ['hasDraftOrder'],
          properties: {
            hasDraftOrder: { type: 'boolean', description: 'Denotes whether a draft order exists', example: true },
            items: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/DraftOrderLineItem',
              },
            },
            itemCount: { type: 'integer', description: 'Total quantity of all items in order', example: 5 },
            subtotal: { type: 'number', description: 'Order subtotal before tax', example: 1250 },
            total: { type: 'number', description: 'Order total', example: 1500 },
          },
        },
        DraftOrderLineItem: {
          type: 'object',
          required: ['title', 'quantity', 'unitPrice', 'lineTotal'],
          properties: {
            title: { type: 'string', description: 'Product title', example: 'Banana' },
            quantity: { type: 'integer', description: 'Quantity in order', example: 3 },
            unitPrice: { type: 'number', description: 'Price per unit', example: 85 },
            lineTotal: { type: 'number', description: 'Total for this line item', example: 255 },
          },
        },
        CancelDraftOrderRequest: {
          type: 'object',
          required: ['data'],
          properties: {
            data: {
              $ref: '#/components/schemas/CancelDraftOrderRequestData',
            },
          },
        },
        CancelDraftOrderRequestData: {
          type: 'object',
          properties: {
            draftOrderId: { type: 'string', description: 'The draft order ID to be canceled', example: 'ord_123' },
          },
        },
        GetPrisonProductsResponse: {
          type: 'object',
          required: [
            'prison',
            'region_id',
            'sales_channel_id',
            'category',
            'categories',
            'count',
            'limit',
            'offset',
            'products',
          ],
          properties: {
            prison: { type: 'string', description: "The prison's id", example: 'CKI' },
            region_id: {
              type: 'string',
              description: "The prison's region",
              example: 'reg_01KW9XQ1X6GDZTBHWA3HB2KM4E',
            },
            sales_channel_id: {
              type: 'string',
              description: "The prison's sales channel",
              example: 'sc_01KW9XQ1ZB0TQ6P4V2J7Y0M3RA',
            },
            category: {
              type: 'string',
              nullable: true,
              description: 'The requested selection category, if any',
              example: 'BATTERIES',
            },
            categories: {
              type: 'array',
              description: "Every category of the prison's products",
              items: { $ref: '#/components/schemas/PrisonProductCategory' },
            },
            count: {
              type: 'integer',
              description: 'How many products match the request',
              example: 27,
            },
            limit: { type: 'integer', description: 'The most products returned', example: 20 },
            offset: { type: 'integer', description: 'How many products were skipped', example: 0 },
            products: {
              type: 'array',
              description: 'The page of products, in title order',
              items: { $ref: '#/components/schemas/PrisonProduct' },
            },
          },
        },
        PrisonProductCategory: {
          type: 'object',
          required: ['name', 'count'],
          properties: {
            name: { type: 'string', description: 'The selection category', example: 'BATTERIES' },
            count: { type: 'integer', description: "How many of the prison's products are in it", example: 2 },
          },
        },
        PrisonProduct: {
          type: 'object',
          required: [
            'id',
            'title',
            'description',
            'thumbnail',
            'selectionCategory',
            'allergens',
            'variantId',
            'price',
            'currencyCode',
          ],
          properties: {
            id: { type: 'string', description: 'The product ID', example: 'prod_01M9G6KTGC36AZZ5XC3KKH06F5' },
            title: { type: 'string', description: 'Product title', example: '12pk Mini Cookie Creams' },
            description: {
              type: 'string',
              nullable: true,
              description: 'Product description',
              example: 'Nutini Mini Cream biscuits',
            },
            thumbnail: { type: 'string', nullable: true, description: "URL of the product's image" },
            selectionCategory: {
              type: 'string',
              description: 'The selection category, or UNCATEGORISED',
              example: 'BISCUITS',
            },
            allergens: {
              type: 'array',
              nullable: true,
              description: 'The allergens the product contains: null if not known yet, empty if it has none',
              items: { type: 'string' },
              example: ['MILK', 'WHEAT'],
            },
            variantId: {
              type: 'string',
              nullable: true,
              description: "The product's variant, to add to a basket",
              example: 'variant_01M9G6KV1VX3EG62MNFVKN37PV',
            },
            price: {
              type: 'number',
              nullable: true,
              description: 'The price in pounds, or null if it has no price',
              example: 1.25,
            },
            currencyCode: { type: 'string', description: 'The currency of the price', example: 'gbp' },
          },
        },
        ErrorResponse: {
          type: 'object',
          required: ['status'],
          properties: {
            status: { type: 'integer', example: 500 },
            errorCode: { type: 'string' },
            userMessage: { type: 'string' },
            developerMessage: { type: 'string' },
            moreInfo: { type: 'string' },
          },
        },
      },
    },
  },
  apis: ['./src/api/internal/**/*.ts'],
})

fs.writeFileSync('./src/oas/internal.oas.json', JSON.stringify(spec, null, 2))
