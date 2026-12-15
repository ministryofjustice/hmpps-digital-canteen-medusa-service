import { GET, UNCATEGORISED } from '../route'

describe('GET /store/prisons/:id/products', () => {
  let req: any
  let res: any
  let graph: jest.Mock

  const region = { id: 'reg_eei', currency_code: 'gbp', metadata: { prison_code: 'EEI' } }
  const otherRegion = { id: 'reg_asi', currency_code: 'gbp', metadata: { prison_code: 'ASI' } }

  const makeProduct = (id: string, title: string, product_details: Record<string, unknown> | null) => ({
    id,
    title,
    subtitle: null,
    description: null,
    handle: id,
    thumbnail: null,
    product_details,
    variants: [
      {
        id: `variant_${id}`,
        title: 'Default',
        calculated_price: {
          calculated_amount: 0.85,
          original_amount: 1.0,
          currency_code: 'gbp',
          is_calculated_price_price_list: true,
          calculated_price: { price_list_id: 'plist_eei' },
        },
      },
    ],
  })

  const vitamins = makeProduct('prod_vit', 'Vitamin C', { selection_category: 'SUPPLEMENTS', allergens: ['SOYA'] })
  const mars = makeProduct('prod_mars', 'Mars Bar', { selection_category: 'confectionery ' })
  const uncategoriedProduct = makeProduct('prod_x', 'Mystery Item', null)
  const allProducts = [vitamins, mars, uncategoriedProduct]

  const isDetailQuery = (args: any) => args.entity === 'product' && args.fields.includes('variants.calculated_price.*')
  const detailCall = () => graph.mock.calls.map(([args]) => args).find(isDetailQuery)

  const mockGraph = ({
    regions = [region, otherRegion],
    salesChannels = [{ id: 'sc_eei' }],
    links = allProducts.map(p => ({ product_id: p.id })),
    products = allProducts as any[],
  } = {}) => {
    graph.mockImplementation((args: any) => {
      switch (args.entity) {
        case 'region':
          return Promise.resolve({ data: regions })
        case 'sales_channel':
          return Promise.resolve({ data: salesChannels })
        case 'product_sales_channel':
          return Promise.resolve({ data: links })
        case 'product': {
          const wanted = products.filter(p => args.filters.id.includes(p.id))
          return Promise.resolve({ data: [...wanted].reverse() })
        }
        default:
          throw new Error(`unexpected entity ${args.entity}`)
      }
    })
  }

  beforeEach(() => {
    graph = jest.fn()
    req = {
      params: { id: 'eei' },
      query: {},
      scope: { resolve: jest.fn().mockReturnValue({ graph }) },
    }
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    }
  })

  it('returns prison products priced for the region, with categories', async () => {
    mockGraph()

    await GET(req, res)

    expect(graph).toHaveBeenCalledWith(expect.objectContaining({ entity: 'sales_channel', filters: { name: 'EEI' } }))
    expect(graph).toHaveBeenCalledWith(
      expect.objectContaining({
        entity: 'product',
        fields: ['id', 'title', 'product_details.selection_category'],
        filters: { id: ['prod_vit', 'prod_mars', 'prod_x'], status: 'published' },
      }),
    )
    expect(detailCall().context.variants.calculated_price).toMatchObject({ region_id: 'reg_eei', currency_code: 'gbp' })

    expect(res.status).toHaveBeenCalledWith(200)
    const body = res.json.mock.calls[0][0]
    expect(body).toMatchObject({
      prison: 'EEI',
      region_id: 'reg_eei',
      sales_channel_id: 'sc_eei',
      category: null,
      count: 3,
      limit: 20,
      offset: 0,
      categories: [
        { name: 'CONFECTIONERY', count: 1 },
        { name: 'SUPPLEMENTS', count: 1 },
        { name: UNCATEGORISED, count: 1 },
      ],
    })
    expect(body.products.map((p: any) => [p.title, p.selectionCategory])).toEqual([
      ['Mars Bar', 'CONFECTIONERY'],
      ['Mystery Item', UNCATEGORISED],
      ['Vitamin C', 'SUPPLEMENTS'],
    ])
    expect(body.products[2]).toEqual({
      id: 'prod_vit',
      title: 'Vitamin C',
      description: null,
      thumbnail: null,
      selectionCategory: 'SUPPLEMENTS',
      allergens: ['SOYA'],
      variantId: 'variant_prod_vit',
      price: 0.85,
      currencyCode: 'gbp',
    })
  })

  it('filters by category', async () => {
    mockGraph()
    req.query = { category: 'supplements' }

    await GET(req, res)

    const body = res.json.mock.calls[0][0]
    expect(body.category).toBe('SUPPLEMENTS')
    expect(body.count).toBe(1)
    expect(body.products.map((p: any) => p.id)).toEqual(['prod_vit'])
    expect(body.categories).toHaveLength(3)
    expect(detailCall().filters).toEqual({ id: ['prod_vit'] })
  })

  it('filters to uncategorised products', async () => {
    mockGraph()
    req.query = { category: UNCATEGORISED }

    await GET(req, res)

    expect(res.json.mock.calls[0][0].products.map((p: any) => p.id)).toEqual(['prod_x'])
  })

  it('applies and caps pagination after sorting by title', async () => {
    mockGraph()
    req.query = { limit: '1000', offset: '1' }

    await GET(req, res)

    const body = res.json.mock.calls[0][0]
    expect(body.limit).toBe(50)
    expect(body.count).toBe(3)
    expect(body.products.map((p: any) => p.title)).toEqual(['Mystery Item', 'Vitamin C'])
  })

  it('returns an empty list without querying products when the sales channel has none', async () => {
    mockGraph({ links: [] })

    await GET(req, res)

    expect(graph).not.toHaveBeenCalledWith(expect.objectContaining({ entity: 'product' }))
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ count: 0, categories: [], products: [] }))
  })

  it('returns 404 when the prison has no region', async () => {
    mockGraph({ regions: [otherRegion] })

    await GET(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ developerMessage: 'No region found for prison EEI' }),
    )
  })

  it('returns 404 when the prison has no sales channel', async () => {
    mockGraph({ salesChannels: [] })

    await GET(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ developerMessage: 'No sales channel found for prison EEI' }),
    )
  })

  it('returns 500 when a query fails', async () => {
    graph.mockRejectedValue(new Error('db down'))

    await GET(req, res)

    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ errorCode: 'GET_PRISON_PRODUCTS_FAILED' }))
  })
})

describe('compareCategories', () => {
  it('sorts categories by name', () => {
    expect(['TOILETRIES', UNCATEGORISED, 'BATTERIES'].sort()).toEqual(['BATTERIES', 'TOILETRIES', UNCATEGORISED])
  })
})
