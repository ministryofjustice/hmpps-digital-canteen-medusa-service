/* eslint-disable no-await-in-loop */
import { ExecArgs, MedusaContainer } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import {
  createApiKeysWorkflow,
  createRegionsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
} from '@medusajs/medusa/core-flows'
import { prisons } from '../config/prisons'

/**
 * Syncs every prison in src/config/prisons.ts into Medusa, creating any that are missing:
 * Skip existing
 */
async function setupPrisons(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const salesChannelService = container.resolve(Modules.SALES_CHANNEL)

  const { data: existingRegions } = await query.graph({
    entity: 'region',
    fields: ['id', 'metadata'],
  })

  for (const prison of prisons) {
    // region
    const region = existingRegions.find(r => r.metadata?.prison_code === prison.code)

    if (!region) {
      await createRegionsWorkflow(container).run({
        input: {
          regions: [
            {
              name: prison.name,
              currency_code: 'gbp',
              metadata: {
                prison_code: prison.code,
              },
            },
          ],
        },
      })

      logger.info(`Created region for ${prison.code}`)
    }

    // Sales channel
    let [salesChannel] = await salesChannelService.listSalesChannels({ name: prison.code })

    if (!salesChannel) {
      const [createdChannel] = await salesChannelService.createSalesChannels([
        {
          name: prison.code,
          description: prison.name,
        },
      ])

      salesChannel = createdChannel
      logger.info(`Created sales channel ${prison.code}`)
    }

    // publishable key
    const apiKeyTitle = `${prison.code} Publishable API Key`

    const {
      data: [existingApiKey],
    } = await query.graph({
      entity: 'api_key',
      fields: ['id', 'sales_channels.id'],
      filters: { title: apiKeyTitle },
    })

    let apiKeyId: string | undefined = existingApiKey?.id
    const linkedChannelIds = (existingApiKey?.sales_channels ?? []).map(sc => sc?.id)

    if (!apiKeyId) {
      const {
        result: [createdApiKey],
      } = await createApiKeysWorkflow(container).run({
        input: {
          api_keys: [
            {
              title: apiKeyTitle,
              type: 'publishable',
              created_by: 'seed',
            },
          ],
        },
      })

      apiKeyId = createdApiKey.id
      logger.info(`Created publishable key for ${prison.code}`)
    }

    if (!linkedChannelIds.includes(salesChannel.id)) {
      await linkSalesChannelsToApiKeyWorkflow(container).run({
        input: {
          id: apiKeyId,
          add: [salesChannel.id],
        },
      })

      logger.info(`Linked API key to sales channel ${prison.code}`)
    }
  }
}

export default async function setupPrisonsScript({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const pg = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)
  // transaction-scoped advisory lock means only one  setup at a time
  await pg.transaction(async trx => {
    await trx.raw('SELECT pg_advisory_xact_lock(hashtext(?))', ['setup-prisons'])
    await setupPrisons(container)
  })

  logger.info('Prison setup complete')
}
