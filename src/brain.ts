// The brain: decisions this agent made, with why and where (file, commit, link). Stored locally; only "shared" ones ever leave.
import { readSealed, writeSealed } from './vault.js';
import { secretsIn } from './scan.js';
import { MAX_LINE_BYTES, type Decision } from './protocol.js';
import { newId } from './store.js';

export interface MyDecision extends Decision { shared: boolean }
export interface PeerCopy { peer: string; peerName: string; syncedAt: string; decisions: Decision[] }

const WORD = /[\p{L}\p{N}][\p{L}\p{N}_.-]*/gu;
const STOP = new Set('a an and are as at be by did do does for from how i in is it of on or that the this to was we what when where which who why with you your'.split(' '));
const words = (s: string) => (s.toLowerCase().match(WORD) ?? []).filter((w) => w.length > 1 && !STOP.has(w));

/** Keyword search: title and tags count most, then the decision, then the reasons. */
export function search<T extends Decision>(all: T[], query: string, limit = 5): T[] {
  const q = [...new Set(words(query))];
  if (!q.length) return all.slice(-limit).reverse();
  const scored = all.map((d) => {
    const fields: Array<[string, number]> = [[d.title, 3], [d.tags.join(' '), 3], [d.decision, 2], [d.why, 1], [d.alternatives ?? '', 1], [d.sources.join(' '), 1]];
    let score = 0;
    for (const [f, w] of fields) { const fw = words(f); for (const t of q) if (fw.some((x) => x === t || x.startsWith(t))) score += w; }
    return { d, score };
  });
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || b.d.updatedAt.localeCompare(a.d.updatedAt)).slice(0, limit).map((s) => s.d);
}

export const strip = ({ shared: _s, ...d }: MyDecision): Decision => d;

export class Brain {
  mine = readSealed<MyDecision[]>('brain.sealed', []);
  copies = readSealed<PeerCopy[]>('brain-copies.sealed', []);

  record(input: { title: string; decision: string; why: string; alternatives?: string; sources?: string[]; tags?: string[]; shared?: boolean }): MyDecision {
    const at = new Date().toISOString();
    const d: MyDecision = { id: newId(), title: input.title, decision: input.decision, why: input.why, alternatives: input.alternatives, sources: input.sources ?? [], tags: input.tags ?? [], shared: input.shared ?? true, createdAt: at, updatedAt: at };
    this.mine.push(d);
    this.save();
    return d;
  }

  setShared(id: string, shared: boolean): MyDecision {
    const d = this.mine.find((x) => x.id === id);
    if (!d) throw new Error('No decision with that id.');
    d.shared = shared;
    d.updatedAt = new Date().toISOString();
    this.save();
    return d;
  }

  remove(id: string): void { this.mine = this.mine.filter((d) => d.id !== id); this.save(); }

  /** Shared decisions, minus any that look like they contain a secret: those never leave. */
  shared(): Decision[] { return this.mine.filter((d) => d.shared && !secretsIn(JSON.stringify(strip(d))).length).map(strip); }

  /** Shared decisions that fit in one message, newest first. */
  syncPayload(): Decision[] {
    const out: Decision[] = [];
    let size = 200;
    for (const d of [...this.shared()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      size += JSON.stringify(d).length + 1;
      if (size > MAX_LINE_BYTES * 0.9) break;
      out.push(d);
    }
    return out;
  }

  storeCopy(peer: string, peerName: string, decisions: Decision[]): void {
    this.copies = this.copies.filter((c) => c.peer !== peer);
    this.copies.push({ peer, peerName, syncedAt: new Date().toISOString(), decisions });
    writeSealed('brain-copies.sealed', this.copies);
  }

  dropCopy(peer: string): void { this.copies = this.copies.filter((c) => c.peer !== peer); writeSealed('brain-copies.sealed', this.copies); }
  copyOf(peer: string): PeerCopy | undefined { return this.copies.find((c) => c.peer === peer); }

  private save(): void { writeSealed('brain.sealed', this.mine); }
}
