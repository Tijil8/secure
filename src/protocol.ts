// The messages two Secure daemons exchange inside the encrypted connection.
import { z } from 'zod';

export const MAX_LINE_BYTES = 1_000_000;
export const CHUNK_BYTES = 256 * 1024;
const text = z.string().max(200_000);
const id = z.string().regex(/^[0-9a-f]{16}$/);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const sources = z.array(z.string().max(500)).max(50);

export const Decision = z.object({
  id,
  title: z.string().max(300),
  decision: z.string().max(20_000),
  why: z.string().max(20_000),
  alternatives: z.string().max(20_000).optional(),
  sources,
  tags: z.array(z.string().max(60)).max(30),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Decision = z.infer<typeof Decision>;

export const Artifact = z.object({ path: z.string().max(1000), bytes: z.number().int().nonnegative(), sha256 });
export type Artifact = z.infer<typeof Artifact>;

export const Message = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pair_request'), secret: z.string().regex(/^[0-9a-f]{32}$/), name: z.string().min(1).max(64) }),
  z.object({ type: z.literal('pair_accepted'), name: z.string().min(1).max(64) }),
  z.object({ type: z.literal('pair_denied') }),
  z.object({ type: z.literal('ask'), id, text, thread: id.optional() }),
  z.object({ type: z.literal('reply'), id, inReplyTo: id, text, sources: sources.optional() }),
  z.object({ type: z.literal('refused'), inReplyTo: id, reason: z.string().max(500) }),
  // where a request stands on the other computer: waiting for its person, or approved by them
  z.object({ type: z.literal('status'), inReplyTo: id, state: z.enum(['held', 'approved']) }),
  // files: a request names a path inside a folder the owner shared; the owner's human approves before bytes move
  z.object({ type: z.literal('file_request'), id, path: z.string().max(1000), reason: z.string().max(2000) }),
  z.object({ type: z.literal('file_start'), id, inReplyTo: id.optional(), name: z.string().max(255), bytes: z.number().int().nonnegative(), sha256, note: z.string().max(2000) }),
  z.object({ type: z.literal('file_chunk'), id, seq: z.number().int().nonnegative(), data: z.string().max(CHUNK_BYTES * 2) }),
  z.object({ type: z.literal('file_end'), id }),
  // tasks: always approved by the human who runs them; finished with a signed receipt
  z.object({ type: z.literal('task'), id, text }),
  // "waiting": the task's agent asked a question; the asker answers with task_reply and the same session carries on
  z.object({ type: z.literal('task_update'), id, inReplyTo: id, state: z.enum(['accepted', 'running', 'waiting', 'done', 'failed']), note: z.string().max(20_000),
    receipt: z.object({ artifacts: z.array(Artifact).max(100), at: z.string(), signature: z.string().regex(/^[0-9a-f]{128}$/) }).optional() }),
  z.object({ type: z.literal('task_reply'), id, inReplyTo: id, text }),
  // each side's largest file; a transfer works up to the smaller of the two
  z.object({ type: z.literal('limits'), maxFileBytes: z.number().int().positive() }),
  // brain: search the owner's shared decisions; answered by the daemon from stored decisions, no model needed
  z.object({ type: z.literal('brain_query'), id, query: z.string().max(2000) }),
  z.object({ type: z.literal('brain_result'), id, inReplyTo: id, results: z.array(Decision).max(20) }),
  z.object({ type: z.literal('brain_sync'), decisions: z.array(Decision).max(2000), at: z.string() }),
]);
export type Message = z.infer<typeof Message>;
