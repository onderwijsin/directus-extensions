import type { DirectusCampaign } from '../services'
import type { CampaignIngestionResult } from './types'

import { InvalidPayloadError } from '@directus/errors'
import { loopsLmxAstSchema, type LoopsLmxAst } from '@onderwijsin/loops-core'

/**
 * Validates the parser output before it becomes durable archive data.
 * @param ast - Parser output.
 * @returns Validated LMX AST.
 */
export const validateLmxAst = (ast: unknown): LoopsLmxAst => {
	const result = loopsLmxAstSchema.safeParse(ast)
	if (!result.success)
		throw new InvalidPayloadError({ reason: 'Loops LMX parser returned an invalid AST' })
	return result.data
}

/**
 * Checks whether a processing claim is still inside its lease.
 * @param record - Existing campaign record.
 * @param now - Current time.
 * @param processingLeaseMs - Lease duration.
 * @returns Whether the claim remains fresh.
 */
export const isFreshProcessingClaim = (
	record: Partial<DirectusCampaign>,
	now: Date,
	processingLeaseMs: number,
): boolean => {
	if (record.ingestion_status !== 'processing' || !record.processing_started_at) return false
	return isFreshLease(record.processing_started_at, now, processingLeaseMs)
}

/**
 * Checks the age of a persisted lease timestamp against the processing window.
 * @param startedAt - Persisted lease timestamp.
 * @param now - Current time.
 * @param leaseMs - Lease duration in milliseconds.
 * @returns Whether the lease is still fresh.
 */
export function isFreshLease(startedAt: string, now: Date, leaseMs: number): boolean {
	const start = Date.parse(startedAt)
	return Number.isFinite(start) && now.getTime() - start < leaseMs
}

/**
 * Converts an unknown failure into a bounded persisted message.
 * @param error - Failure value.
 * @returns Bounded error message.
 */
export const failureMessage = (error: unknown): string => {
	const message = error instanceof Error ? error.message : 'Unknown ingestion failure'
	return message.slice(0, 2_000)
}

/**
 * Reports an observed campaign without crediting this delivery for its archive.
 * @param campaign - Campaign ID and persisted status.
 * @param recipientId - Recipient recorded for this delivery.
 * @returns The campaign outcome for a delivery that did not finish the archive.
 */
export function observedCampaign(
	campaign: Pick<DirectusCampaign, 'id' | 'ingestion_status'>,
	recipientId: string | null = null,
): CampaignIngestionResult {
	const status = campaign.ingestion_status
	return {
		ignored: false,
		claimedCampaign: false,
		campaignId: campaign.id,
		recipientId,
		status:
			status === 'success' || status === 'partial' || status === 'failed'
				? status
				: 'processing',
	}
}
