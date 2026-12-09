import type { DirectusCampaign } from '../services'
import type {
	CampaignArchiveUpdate,
	CampaignClaim,
	CampaignClaimInput,
	CampaignEmailSent,
	CampaignIngestionDependencies,
	CampaignLease,
} from './types'

import { InternalServerError, InvalidPayloadError } from '@directus/errors'
import { isDefined, attempt } from '@onderwijsin/directus-extension-utils'

import { isFreshProcessingClaim } from './validation'

const campaignFields = [
	'id',
	'loops_campaign_id',
	'loops_email_message_id',
	'ingestion_status',
	'processing_started_at',
]

/**
 * Finds a campaign using either stable Loops identity.
 * @param dependencies - Campaign persistence dependencies.
 * @param loopsCampaignId - Loops campaign identifier.
 * @param loopsEmailMessageId - Loops email-message identifier.
 * @returns The matching campaign, if present.
 */
const findCampaignByIdentity = async (
	dependencies: CampaignIngestionDependencies,
	loopsCampaignId: string,
	loopsEmailMessageId: string,
) => {
	const records = await dependencies.campaigns.readByQuery({
		filter: {
			_or: [
				{ loops_campaign_id: { _eq: loopsCampaignId } },
				{ loops_email_message_id: { _eq: loopsEmailMessageId } },
			],
		},
		fields: campaignFields,
		limit: 1,
	})
	const record = records[0]
	return !isDefined(record) ? null : record
}

/**
 * Creates an owned claim using the timestamp precision actually stored by the database.
 * @param record - Persisted campaign record.
 * @returns The campaign and its processing lease.
 */
function claimFromWrite(record: DirectusCampaign): CampaignClaim {
	if (record.ingestion_status !== 'processing' || !record.processing_started_at) {
		return { record, lease: null }
	}
	return { record, lease: { campaignId: record.id, startedAt: record.processing_started_at } }
}

/**
 * Atomically reclaims a failed campaign or a stale processing lease.
 * @param dependencies - Campaign persistence dependencies.
 * @param record - Previously observed campaign record.
 * @param processingStartedAt - Replacement lease timestamp.
 * @returns The campaign with the replacement lease, or null if another attempt won.
 */
const reclaimCampaign = async (
	dependencies: CampaignIngestionDependencies,
	record: DirectusCampaign,
	processingStartedAt: string,
): Promise<DirectusCampaign | null> => {
	const expectedStartedAt = record.processing_started_at && new Date(record.processing_started_at)
	// ItemsService.updateByQuery selects keys before updating. Keep the lease check in the UPDATE.
	return dependencies.database.transaction(async (transaction) => {
		const updated = await transaction(dependencies.options.LOOPS_CAMPAIGNS_COLLECTION)
			.where('id', record.id)
			.where('ingestion_status', record.ingestion_status)
			.where('processing_started_at', expectedStartedAt)
			.update({
				ingestion_status: 'processing',
				ingestion_error: null,
				processing_started_at: new Date(processingStartedAt),
			})
		if (updated === 0) return null

		const campaigns = await dependencies.createCampaignService(transaction)
		return campaigns.readOne(record.id, { fields: campaignFields })
	})
}

/**
 * Saves an archive outcome only while the attempt owns the processing lease.
 * @param dependencies - Campaign persistence dependencies.
 * @param lease - Lease owned by the attempt.
 * @param update - Completed or failed archive fields.
 * @returns Whether the outcome was committed.
 */
export function finishCampaignClaim(
	dependencies: CampaignIngestionDependencies,
	lease: CampaignLease,
	update: CampaignArchiveUpdate,
): Promise<boolean> {
	return dependencies.database.transaction(async (transaction) => {
		const held = await transaction(dependencies.options.LOOPS_CAMPAIGNS_COLLECTION)
			.where('id', lease.campaignId)
			.where('ingestion_status', 'processing')
			.where('processing_started_at', new Date(lease.startedAt))
			.forUpdate()
			.first('id')
		if (!held) return false

		// Keep Directus field conversion and item hooks on the same connection as the lease check.
		const campaigns = await dependencies.createCampaignService(transaction)
		await campaigns.updateOne(lease.campaignId, update)
		return true
	})
}

/**
 * Claims a campaign without holding a database lock over external work.
 * @param event - Validated campaign event.
 * @param dependencies - Campaign persistence dependencies.
 * @param now - Current time.
 * @returns Campaign claim and ownership state.
 */
export const claimCampaign = async (
	event: CampaignEmailSent,
	dependencies: CampaignIngestionDependencies,
	now: Date,
): Promise<CampaignClaim> => {
	const startedAt = now.toISOString()
	const processingLeaseMs = dependencies.options.LOOPS_CAMPAIGN_PROCESSING_LEASE_MS

	const input: CampaignClaimInput = {
		loops_campaign_id: event.campaignId,
		loops_email_message_id: event.email.emailMessageId,
		campaign_name: event.campaignName,
		mailing_list_ids: event.mailingLists?.map((list) => list.id) ?? [],
		sent_at: new Date(event.eventTime * 1_000).toISOString(),
		ingestion_status: 'processing',
		processing_started_at: startedAt,
	}

	const existing = await findCampaignByIdentity(
		dependencies,
		event.campaignId,
		event.email.emailMessageId,
	)
	if (existing) {
		if (
			existing.loops_campaign_id !== event.campaignId ||
			existing.loops_email_message_id !== event.email.emailMessageId
		) {
			throw new InvalidPayloadError({
				reason: 'Existing campaign identity conflicts with the Loops webhook',
			})
		}
		if (
			existing.ingestion_status === 'success' ||
			existing.ingestion_status === 'partial' ||
			isFreshProcessingClaim(existing, now, processingLeaseMs)
		) {
			return { record: existing, lease: null }
		}

		if (existing.ingestion_status !== 'failed' && existing.ingestion_status !== 'processing') {
			return { record: existing, lease: null }
		}
		const reclaimed = await reclaimCampaign(dependencies, existing, startedAt)
		if (!reclaimed) {
			// Check if there was a race condition on the reclaim
			const current = await findCampaignByIdentity(
				dependencies,
				event.campaignId,
				event.email.emailMessageId,
			)
			if (current) return { record: current, lease: null }
			throw new InternalServerError()
		}
		// A coarse database timestamp can round a very short stale lease back to its previous value.
		if (
			existing.ingestion_status === 'processing' &&
			reclaimed.processing_started_at === existing.processing_started_at
		) {
			return { record: reclaimed, lease: null }
		}
		return claimFromWrite(reclaimed)
	}

	const { data: record, error } = await attempt(() =>
		dependencies.database.transaction(async (transaction) => {
			// Read back the stored timestamp before another attempt can replace the new lease.
			const campaigns = await dependencies.createCampaignService(transaction)
			const id = await campaigns.createOne(input)
			return campaigns.readOne(id, { fields: campaignFields })
		}),
	)

	if (error || !record) {
		// Check whether a race condition applied on claim
		const racedRecord = await findCampaignByIdentity(
			dependencies,
			event.campaignId,
			event.email.emailMessageId,
		)
		if (racedRecord) return { record: racedRecord, lease: null }
		throw error
	}

	return claimFromWrite(record)
}
