import type { CampaignDelivery, CampaignIngestionResult, CompletedCampaignStatus } from './types'

import { initializeCache } from '@onderwijsin/directus-extension-utils/server'

import { isFreshLease, observedCampaign } from './validation'

interface CompletedCampaign {
	campaignId: string
	status: CompletedCampaignStatus
}

const completedCampaigns = initializeCache(
	{ CACHE_ENABLED: true, CACHE_STORE: 'memory' },
	{ ttl: 300_000, maxKeys: 256, namespace: 'directus:extensions:loops:campaigns' },
)
const localClaims = new Map<string, Promise<CampaignDelivery>>()

/**
 * Shares the database claim across deliveries handled by the same Directus process.
 * @param key - Stable key for the campaign collection and both Loops identities.
 * @param leaseMs - Processing lease duration in milliseconds.
 * @param prepare - Work to prepare and claim the delivery before fetching content.
 * @returns The campaign outcome for this delivery.
 */
export async function ingestWithLocalClaim(
	key: string,
	leaseMs: number,
	prepare: () => Promise<CampaignDelivery>,
): Promise<CampaignIngestionResult> {
	for (;;) {
		const completed = await completedCampaigns?.get<CompletedCampaign>(key)
		if (completed) {
			return observedCampaign({
				id: completed.campaignId,
				ingestion_status: completed.status,
			})
		}

		const active = localClaims.get(key)
		if (!active) return finishOnCacheMiss(key, prepare())

		const { claim } = await active
		if (!claim.lease || isFreshLease(claim.lease.startedAt, new Date(), leaseMs)) {
			return observedCampaign(claim.record)
		}

		// Another delivery can replace the expired lease while this delivery awaits the claim.
		if (localClaims.get(key) === active) localClaims.delete(key)
	}
}

/**
 * Finishes a delivery and caches a completed archive observed or committed by its claim.
 * @param key - Stable key for the campaign collection and both Loops identities.
 * @param pending - Promise for the new database claim and its delivery work.
 * @returns The campaign outcome for the delivery that led the lookup.
 */
async function finishOnCacheMiss(
	key: string,
	pending: Promise<CampaignDelivery>,
): Promise<CampaignIngestionResult> {
	localClaims.set(key, pending)
	try {
		const { claim, finish } = await pending
		const result = await finish()
		const { campaignId, status } = result
		if (
			(!claim.lease || result.claimedCampaign) &&
			campaignId !== null &&
			(status === 'success' || status === 'partial')
		) {
			await completedCampaigns?.set<CompletedCampaign>(key, { campaignId, status })
		}

		return result
	} finally {
		if (localClaims.get(key) === pending) localClaims.delete(key)
	}
}
