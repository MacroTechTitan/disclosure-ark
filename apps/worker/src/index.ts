import { STAGES } from './stages.ts';

// Phase 3 replaces this with the queue consumer. Credentials come from the environment only:
// the R2 token is read + put-to-quarantine, and no key anywhere has delete (SPEC §12).
console.log(`Disclosure Ark worker skeleton: ${STAGES.length} stages defined; ingest arrives in Phase 3.`);
