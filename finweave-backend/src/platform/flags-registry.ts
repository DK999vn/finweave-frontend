export interface FeatureFlagDefinition {
  readonly name: string;
  readonly defaultEnabled: boolean;
  readonly owner: string;
  readonly expiresAt: string;
  readonly purpose: string;
}

export const FLAG_REGISTRY: readonly FeatureFlagDefinition[] = [
  {
    name: 'ai.assistant.enabled',
    defaultEnabled: true,
    owner: 'assistant',
    expiresAt: '2027-06-01T00:00:00Z',
    purpose: 'Kill switch for AI Assistant chat and ReAct',
  },
  {
    name: 'ai.ocr.enabled',
    defaultEnabled: true,
    owner: 'ingestion',
    expiresAt: '2027-06-01T00:00:00Z',
    purpose: 'Kill switch for receipt and screenshot OCR',
  },
  {
    name: 'ai.voice.enabled',
    defaultEnabled: true,
    owner: 'assistant',
    expiresAt: '2027-06-01T00:00:00Z',
    purpose: 'Kill switch for voice transcription and TTS',
  },
  {
    name: 'demo.sandbox.enabled',
    defaultEnabled: true,
    owner: 'identity',
    expiresAt: '2027-06-01T00:00:00Z',
    purpose: 'Kill switch for reviewer synthetic sample workspace',
  },
  {
    name: 'commerce.advisor.enabled',
    defaultEnabled: true,
    owner: 'commerce',
    expiresAt: '2027-06-01T00:00:00Z',
    purpose: 'Kill switch for shopping decision advisor',
  },
  {
    name: 'offline.queue.enabled',
    defaultEnabled: true,
    owner: 'ledger',
    expiresAt: '2027-06-01T00:00:00Z',
    purpose: 'Kill switch for browser offline write queue',
  },
  {
    name: 'commerce.affiliate.enabled',
    defaultEnabled: false,
    owner: 'commerce',
    expiresAt: '2027-06-01T00:00:00Z',
    purpose: 'Disabled affiliate link decorator per ADR-0019',
  },
] as const;

export const FLAG_DEFAULTS: Readonly<Record<string, boolean>> = Object.fromEntries(
  FLAG_REGISTRY.map(f => [f.name, f.defaultEnabled]),
);
