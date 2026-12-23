import type {
    MedusaRequest,
    MedusaResponse,
} from '@medusajs/framework/http'

import {
    ContainerRegistrationKeys,
} from '@medusajs/framework/utils'
import {GET} from '../[id]/route';


jest.mock("@medusajs/framework/utils", () => ({
    ContainerRegistrationKeys: {
        QUERY: "query",
    },
    QueryContext: jest.fn((context) => context),
}))

describe("GET Product Details API", () => {
    let req: MedusaRequest
    let res: MedusaResponse

    let mockGraph: jest.Mock
    let mockResolve: jest.Mock
    let mockStatus: jest.Mock
    let mockJson: jest.Mock

    const mockRegion = {
        id: "reg_123",
        currency_code: "gbp",
        metadata: {
            prison_code: "PRISON_001",
        },
    }

    const mockProduct = {
        id: "prod_123",
        title: "Test Product",
        description: "Test Description",
        thumbnail: "test-image.jpg",
        variants: [
            {
                id: "variant_123",
                calculated_price: {
                    calculated_amount: 1500,
                    currency_code: "gbp",
                },
            },
        ],
        product_details: {
            selection_category: "Food",
            allergens: ["Milk"],
            may_contain: ["Nuts"],
            nutrition: "100 calories",
            ingredients: "Milk, Sugar",
        },
    }

    beforeEach(() => {
        jest.clearAllMocks()

        mockGraph = jest.fn()
        mockResolve = jest.fn().mockReturnValue({
            graph: mockGraph,
        })

        mockStatus = jest.fn().mockReturnThis()
        mockJson = jest.fn()

        req = {
            params: {
                id: "prod_123",
            },
            query: {
                prisonId: "PRISON_001",
            },
            scope: {
                resolve: mockResolve,
            },
        } as unknown as MedusaRequest

        res = {
            status: mockStatus,
            json: mockJson,
        } as unknown as MedusaResponse
    })

     it("should return 400 when prisonId is missing", async () => {
        req.query = {}

        await GET(req, res)

        expect(mockStatus).toHaveBeenCalledWith(400)

        expect(mockJson).toHaveBeenCalledWith({
            message: "prisonId is required",
        })

        expect(mockGraph).not.toHaveBeenCalled()
    })


    it("should return 404 when region is not found", async () => {
        mockGraph.mockResolvedValueOnce({
            data: [
                {
                    id: "reg_999",
                    currency_code: "gbp",
                    metadata: {
                        prison_code: "OTHER_PRISON",
                    },
                },
            ],
        })

        await GET(req, res)

        expect(mockGraph).toHaveBeenCalledWith({
            entity: "region",
            fields: ["id", "currency_code", "metadata"],
        })

        expect(mockStatus).toHaveBeenCalledWith(404)

        expect(mockJson).toHaveBeenCalledWith({
            message: "Region not found for prison PRISON_001",
        })
    })

    it("should return 404 when product is not found", async () => {
        mockGraph
            .mockResolvedValueOnce({
                data: [mockRegion],
            })
            .mockResolvedValueOnce({
                data: [],
            })

        await GET(req, res)

        expect(mockStatus).toHaveBeenCalledWith(404)

        expect(mockJson).toHaveBeenCalledWith({
            message: "Product not found",
        })
    })

    it("should return product details successfully", async () => {
        mockGraph
            .mockResolvedValueOnce({
                data: [mockRegion],
            })
            .mockResolvedValueOnce({
                data: [mockProduct],
            })

        await GET(req, res)

        expect(mockResolve).toHaveBeenCalledWith(
            ContainerRegistrationKeys.QUERY
        )

        expect(mockGraph).toHaveBeenCalledTimes(2)

        expect(mockJson).toHaveBeenCalledWith({
            id: "prod_123",
            title: "Test Product",
            description: "Test Description",
            thumbnail: "test-image.jpg",
            variantId: "variant_123",
            price: 1500,
            currencyCode: "gbp",
            selectionCategory: "Food",
            allergens: ["Milk"],
            may_contain: ["Nuts"],
            nutrition: "100 calories",
            ingredients: "Milk, Sugar",
        })

        expect(mockStatus).not.toHaveBeenCalled()
    })

    it("should return 500 when query.graph throws an error", async () => {
        mockGraph.mockRejectedValueOnce(
            new Error("Database connection failed")
        )

        await GET(req, res)

        expect(mockStatus).toHaveBeenCalledWith(500)

        expect(mockJson).toHaveBeenCalledWith({
            status: 500,
            errorCode: "GET_PRODUCT_DETAILS_FAILED",
            userMessage: "Failed to retrieve product details",
            developerMessage: "Database connection failed",
        })
    })
})