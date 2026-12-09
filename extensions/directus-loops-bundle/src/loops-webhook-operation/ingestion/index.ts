import type { OperationContext } from '@directus/types'
import type { LoopsEnv } from '../../shared/env.schema'
import type {
	CampaignClaim,
	CampaignDelivery,
	CampaignEmailSent,
	CampaignIngestionDependencies,
	CampaignIngestionResult,
} from './types'

import { createLoopsClient } from '../../shared/client'
import { createCampaignService, createRecipientsService, createUsersService } from '../services'
import { ingestWithLocalClaim } from './cache'
import { claimCampaign, finishCampaignClaim } from './campaign'
import { CampaignContentError, materializeCampaignContent } from './content'
import { persistRecipient } from './recipient'
import { failureMessage, observedCampaign } from './validation'

/**
 * Archives a campaign webhook, sharing campaign-only work within the Directus process.
 * @param event - Validated campaign webhook event.
 * @param context - Directus operation context.
 * @param options - Validated Loops environment options.
 * @returns Ingestion outcome for the delivery.
 */
export async function ingestCampaignWebhook(
	event: CampaignEmailSent,
	context: OperationContext,
	options: LoopsEnv,
): Promise<CampaignIngestionResult> {
	if (options.LOOPS_CAMPAIGN_RECIPIENTS_ENABLED) {
		const delivery = await prepareCampaignDelivery(event, context, options)
		return delivery.finish()
	}

	const key = JSON.stringify([
		options.LOOPS_CAMPAIGNS_COLLECTION,
		event.campaignId,
		event.email.emailMessageId,
	])
	return ingestWithLocalClaim(key, options.LOOPS_CAMPAIGN_PROCESSING_LEASE_MS, () =>
		prepareCampaignDelivery(event, context, options),
	)
}

/**
 * Prepares the services and obtains the database claim before fetching Loops content.
 * @param event - Validated campaign webhook event.
 * @param context - Directus operation context.
 * @param options - Validated Loops environment options.
 * @returns The claim and the work this delivery should finish.
 */
async function prepareCampaignDelivery(
	event: CampaignEmailSent,
	context: OperationContext,
	options: LoopsEnv,
): Promise<CampaignDelivery> {
	const schema = await context.getSchema()
	/**
	 * Binds the campaign service to the connection performing the lease check or item write.
	 * @param database - Directus database or active transaction.
	 * @returns The service using the prepared schema.
	 */
	const campaignServiceFor = (database: OperationContext['database']) =>
		createCampaignService({ ...context, database }, options.LOOPS_CAMPAIGNS_COLLECTION, schema)
	const campaigns = await campaignServiceFor(context.database)
	const recipientPersistence = options.LOOPS_CAMPAIGN_RECIPIENTS_ENABLED
		? {
				recipients: await createRecipientsService(
					context,
					options.LOOPS_CAMPAIGN_RECIPIENTS_COLLECTION,
					schema,
				),
				users: await createUsersService(context, schema),
			}
		: null

	const dependencies: CampaignIngestionDependencies = {
		campaigns,
		createCampaignService: campaignServiceFor,
		recipientPersistence,
		loops: createLoopsClient(options),
		database: context.database,
		options,
	}
	const claim = await claimCampaign(event, dependencies, new Date())
	return {
		claim,
		/** @returns The archived outcome for this delivery. */
		finish: () => ingestCampaignEmail(event, dependencies, claim),
	}
}

/**
 * Records the recipient when enabled and reports failures for this delivery.
 * @param event - Validated campaign event.
 * @param dependencies - Campaign and recipient persistence dependencies.
 * @param claim - Database claim for this delivery.
 * @returns The saved recipient ID when recipient archiving is enabled.
 */
async function recordRecipient(
	event: CampaignEmailSent,
	dependencies: CampaignIngestionDependencies,
	claim: CampaignClaim,
): Promise<string | null> {
	if (!dependencies.recipientPersistence) return null

	try {
		const recipient = await persistRecipient(
			event,
			claim.record.id,
			dependencies.recipientPersistence,
		)
		return recipient.id
	} catch (error) {
		if (claim.lease) {
			await finishCampaignClaim(dependencies, claim.lease, {
				ingestion_status: 'failed',
				ingestion_error: failureMessage(error),
			})
		}
		throw error
	}
}

/**
 * Fetches content outside the transaction and commits it using the delivery's lease.
 * @param event - Validated campaign send event.
 * @param dependencies - Persistence and Loops API dependencies.
 * @param claim - Database claim for this delivery.
 * @returns Ingestion outcome for the delivery.
 */
async function ingestCampaignEmail(
	event: CampaignEmailSent,
	dependencies: CampaignIngestionDependencies,
	claim: CampaignClaim,
): Promise<CampaignIngestionResult> {
	const recipientId = await recordRecipient(event, dependencies, claim)
	const { lease, record } = claim
	if (!lease) return observedCampaign(record, recipientId)

	try {
		const update = await materializeCampaignContent(event, dependencies)
		if (await finishCampaignClaim(dependencies, lease, update)) {
			return {
				ignored: false,
				claimedCampaign: true,
				campaignId: record.id,
				recipientId,
				status: update.ingestion_status,
			}
		}
	} catch (error) {
		const contentError = error instanceof CampaignContentError ? error : undefined
		const cause = contentError?.extensions.cause ?? error
		const saved = await finishCampaignClaim(dependencies, lease, {
			ingestion_status: 'failed',
			ingestion_error: failureMessage(cause),
			...(contentError?.extensions.rawResponse === undefined
				? {}
				: { raw_loops_response: contentError.extensions.rawResponse }),
			...(contentError?.extensions.rawLmx === undefined
				? {}
				: { raw_lmx: contentError.extensions.rawLmx }),
		})
		if (saved) throw cause
	}

	const current = await dependencies.campaigns.readOne(record.id, {
		fields: ['id', 'ingestion_status'],
	})
	return observedCampaign(current, recipientId)
}
