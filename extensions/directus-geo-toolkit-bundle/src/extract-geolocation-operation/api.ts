import { InvalidPayloadError } from '@directus/errors'
import { defineOperationApi } from '@directus/extensions-sdk'
import {
	attempt,
	fromEntries,
	isNonBlankString,
	toEntries,
} from '@onderwijsin/directus-extension-utils'
import { z } from 'zod'

import { extractionOptionsSchema } from './utils/options.schema'
import { transformPayload } from './utils/transform'

const triggerSchema = z.object({
	payload: z.unknown().optional(),
	collection: z.unknown().optional(),
})

/** Registers the offline address payload transform. */
export default defineOperationApi({
	id: 'geo-extract-geolocation-operation',
	/**
	 * Validates configuration and returns the complete transformed item payload.
	 * @param options - Resolved Flow options, including payload.
	 * @param context - Flow data chain and schema reader for the triggering collection.
	 * @returns Transformed item or batch.
	 */
	handler: async (options, context) => {
		const parsed = extractionOptionsSchema.safeParse(options)
		if (!parsed.success)
			throw new InvalidPayloadError({
				reason: `Invalid extraction options: ${z.prettifyError(parsed.error)}`,
			})
		const trigger = triggerSchema.safeParse(context.data.$trigger)
		const { payload: triggerPayload, collection } = trigger.data ?? {}
		const { payload = triggerPayload, introspectSchema } = parsed.data
		let { outputs } = parsed.data
		if (introspectSchema !== false && isNonBlankString(collection)) {
			const { collections } = await context.getSchema()
			const fields = collections[collection]?.fields
			if (fields) {
				outputs = fromEntries(
					toEntries(outputs).filter(
						([, destination]) => destination && Object.hasOwn(fields, destination),
					),
				)
			}
		}
		const result = await attempt(() => transformPayload(payload, { ...parsed.data, outputs }))
		if (result.error !== null)
			throw new InvalidPayloadError({
				reason:
					result.error instanceof Error
						? result.error.message
						: 'Invalid extraction payload',
			})
		return result.data
	},
})
