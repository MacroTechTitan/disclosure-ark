/**
 * Ingest pipeline stages (SPEC §4). Each stage is idempotent and records its status per record.
 * Phase 3 implements stages 1–5, 7–8; stage 6 (Maximus OSI classification) lands in Phase 4.
 * Runs on the Mac mini by default, with a Render background worker as fallback.
 */
export const STAGES = [
  { n: 1, key: 'quarantine_scan', tools: ['clamav'], phase: 3 },
  { n: 2, key: 'identify', tools: ['libmagic', 'exiftool', 'tika'], phase: 3 },
  { n: 3, key: 'fingerprint', tools: ['sha256', 'phash', 'simhash'], phase: 3 },
  { n: 4, key: 'extract', tools: ['tika', 'ocrmypdf', 'whisper'], phase: 3 },
  { n: 5, key: 'derive', tools: ['ffmpeg', 'libvips', 'ocrmypdf'], phase: 3 },
  { n: 6, key: 'classify', tools: ['maximus-osi'], phase: 4 },
  { n: 7, key: 'encrypt_commit', tools: ['aes-256-gcm'], phase: 3 },
  { n: 8, key: 'index', tools: ['tsvector', 'pgvector'], phase: 3 },
] as const;

export type StageKey = (typeof STAGES)[number]['key'];
