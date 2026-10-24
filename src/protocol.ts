// The messages two Agent Link daemons exchange inside the encrypted connection.
import { z } from 'zod';

export const MAX_LINE_BYTES = 1_000_000;
const text = z.string().max(200_000);
const id = z.string().regex(/^[0-9a-f]{16}$/);

export const Message = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pair_request'), secret: z.string().regex(/^[0-9a-f]{32}$/), name: z.string().min(1).max(64) }),
  z.object({ type: z.literal('pair_accepted'), name: z.string().min(1).max(64) }),
  z.object({ type: z.literal('pair_denied') }),
  z.object({ type: z.literal('ask'), id, text }),
  z.object({ type: z.literal('reply'), id, inReplyTo: id, text }),
  z.object({ type: z.literal('refused'), inReplyTo: id, reason: z.string().max(500) }),
]);
export type Message = z.infer<typeof Message>;
