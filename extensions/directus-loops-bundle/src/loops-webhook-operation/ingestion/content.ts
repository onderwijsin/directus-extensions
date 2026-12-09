import type { EmailMessageResponse } from 'loops'
import type {
	CampaignArchiveUpdate,
	CampaignEmailSent,
	CampaignIngestionDependencies,
	CompletedCampaignStatus,
} from './types'

import { createError, InvalidPayloadError } from '@directus/errors'
import { parseLoopsLmx, type LoopsLmxAst, type LoopsLmxDiagnostic } from '@onderwijsin/loops-core'

import { validateLmxAst } from './validation'

/**
 * Maps a Loops response and parsed AST into campaign archive fields.
 * @param message - Loops email-message response.
 * @param ast - Validated parsed AST.
 * @param diagnostics - Parser diagnostics.
 * @param status - Outcome of parsing the campaign content.
 * @returns Campaign content update payload.
 */
const loopsMessageToDirectusCampaign = (
	message: EmailMessageResponse,
	ast: LoopsLmxAst,
	diagnostics: LoopsLmxDiagnostic[],
	status: CompletedCampaignStatus,
) =>
	({
		subject: message.subject,
		preview_text: message.previewText,
		from_name: message.fromName,
		from_email: message.fromEmail,
		reply_to_email: message.replyToEmail,
		...(message.ccEmail === undefined ? {} : { cc_email: message.ccEmail }),
		...(message.bccEmail === undefined ? {} : { bcc_email: message.bccEmail }),
		...(message.languageCode === undefined ? {} : { language_code: message.languageCode }),
		email_format: message.emailFormat,
		raw_loops_response: message,
		raw_lmx: message.lmx,
		loops_ast: ast,
		loops_updated_at: message.updatedAt,
		ingestion_status: status,
		ingestion_error:
			diagnostics.length > 0
				? diagnostics
						.map((diagnostic) => diagnostic.message)
						.join('\n')
						.slice(0, 2_000)
				: null,
	}) satisfies CampaignArchiveUpdate

interface CampaignContentErrorExtensions {
	cause: unknown
	rawResponse: unknown
	rawLmx: string | undefined
}

/** Error raised when Loops campaign content cannot be materialized. */
export const CampaignContentError = createError<CampaignContentErrorExtensions>(
	'LOOPS_CAMPAIGN_CONTENT_FAILED',
	({ cause }) =>
		cause instanceof Error ? cause.message : 'Campaign content materialization failed',
	500,
)

/**
 * Fetches, validates, parses, and materializes the canonical campaign content.
 * @param event - Validated campaign event.
 * @param dependencies - Loops and parser dependencies.
 * @returns Materialized campaign content and status.
 */
export const materializeCampaignContent = async (
	event: CampaignEmailSent,
	dependencies: CampaignIngestionDependencies,
) => {
	let emailMessage: EmailMessageResponse | undefined

	try {
		emailMessage = await dependencies.loops.getEmailMessage(event.email.emailMessageId)

		if (emailMessage.campaignId !== undefined && emailMessage.campaignId !== event.campaignId) {
			throw new InvalidPayloadError({
				reason: 'Loops email message belongs to a different campaign',
			})
		}

		const diagnostics: LoopsLmxDiagnostic[] = []
		const ast = validateLmxAst(
			await parseLoopsLmx(emailMessage.lmx, {
				/**
				 * @param diagnostic - LMX diagnostic information.
				 * @returns void
				 */
				onDiagnostic: (diagnostic) => diagnostics.push(diagnostic),
				apiKey: dependencies.options.LOOPS_API_KEY,
				emailType: 'campaign',
			}),
		)
		if (dependencies.options.LOOPS_LMX_PARSING_MODE === 'strict' && diagnostics.length > 0)
			throw new InvalidPayloadError({
				reason: 'LMX parsing produced diagnostics in strict mode',
			})

		const status = diagnostics.length > 0 ? 'partial' : 'success'
		return loopsMessageToDirectusCampaign(emailMessage, ast, diagnostics, status)
	} catch (cause) {
		throw new CampaignContentError({
			cause,
			rawResponse: emailMessage,
			rawLmx: emailMessage?.lmx,
		})
	}
}
