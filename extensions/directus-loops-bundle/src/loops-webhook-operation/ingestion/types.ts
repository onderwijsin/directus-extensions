import type { OperationContext } from '@directus/types'
import type { LoopsWebhook } from '@onderwijsin/loops-core'
import type { LoopsClient } from 'loops'
import type { LoopsEnv } from '../../shared/env.schema'
import type { UserService, CampaignService, DirectusCampaign, RecipientsService } from '../services'

export type CampaignEmailSent = Extract<LoopsWebhook, { eventName: 'campaign.email.sent' }>

export type CompletedCampaignStatus = 'success' | 'partial'
export type CampaignIngestionStatus = 'processing' | CompletedCampaignStatus | 'failed'

export interface CampaignLease {
	campaignId: string
	startedAt: string
}

export interface CampaignClaim {
	record: DirectusCampaign
	lease: CampaignLease | null
}

export interface CampaignDelivery {
	claim: CampaignClaim
	finish: () => Promise<CampaignIngestionResult>
}

export type CampaignArchiveUpdate = Partial<DirectusCampaign> & {
	ingestion_status: CompletedCampaignStatus | 'failed'
}

export type CampaignClaimInput = Pick<
	DirectusCampaign,
	'loops_campaign_id' | 'loops_email_message_id'
> & {
	campaign_name: string
	mailing_list_ids: string[]
	sent_at: string
	ingestion_status: 'processing'
	processing_started_at: string
}

export interface RecipientPersistenceDependencies {
	recipients: RecipientsService
	users: UserService
}

export interface CampaignIngestionDependencies {
	campaigns: CampaignService
	createCampaignService: (database: OperationContext['database']) => Promise<CampaignService>
	recipientPersistence: RecipientPersistenceDependencies | null
	loops: LoopsClient
	database: OperationContext['database']
	options: LoopsEnv
}

export interface CampaignIngestionResult {
	ignored: boolean
	claimedCampaign: boolean
	campaignId: string | null
	recipientId: string | null
	status: CampaignIngestionStatus | 'ignored'
}
