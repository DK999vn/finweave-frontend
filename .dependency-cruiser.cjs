/**
 * Dependency-cruiser rules enforcing module boundaries (code-structure.md §4, §14).
 * Initially configured at severity: 'warn' in P2-01; promoted to 'error' in P2-08.
 */
module.exports = {
  forbidden: [
    {
      name: 'R1-no-circular',
      comment: 'No circular dependencies across modules or files (code-structure.md R1).',
      severity: 'warn',
      from: {},
      to: { circular: true },
    },
    {
      name: 'R2-module-public-api-only',
      comment: 'Module A may only import modules/B/index.ts, never internal files of B (code-structure.md R2).',
      severity: 'warn',
      from: {
        path: '^finweave-backend/src/modules/([^/]+)/',
      },
      to: {
        path: '^finweave-backend/src/modules/([^/]+)/(?!index\\.ts$)',
        pathNot: '^finweave-backend/src/modules/$1/',
      },
    },
    {
      name: 'R3-no-import-assistant',
      comment: 'No business module may import the assistant module (code-structure.md R3).',
      severity: 'warn',
      from: {
        path: '^finweave-backend/src/modules/',
        pathNot: '^finweave-backend/src/modules/assistant/',
      },
      to: {
        path: '^finweave-backend/src/modules/assistant/',
      },
    },
    {
      name: 'R4-domain-pure',
      comment: 'Domain layers must remain pure: no pg, fastify, node:http, fetch, or infra imports (code-structure.md R4).',
      severity: 'warn',
      from: {
        path: '^(?:finweave-backend/src/modules/[^/]+/domain/|finweave-backend/src/engine/|packages/domain/)',
      },
      to: {
        path: '^(?:node:(?:fs|http|https|net|child_process)|.*/infra/)',
      },
    },
    {
      name: 'R5-ops-isolated',
      comment: 'Ops module must not import user business modules (code-structure.md R5).',
      severity: 'warn',
      from: {
        path: '^finweave-backend/src/modules/ops/',
      },
      to: {
        path: '^finweave-backend/src/modules/(?:identity|ledger|market|ingestion|planning|commerce|automation|assistant|privacy|notification)/',
      },
    },
    {
      name: 'R6-privacy-isolated',
      comment: 'Privacy module must not import other business modules; use PersonalDataPort (code-structure.md R6).',
      severity: 'warn',
      from: {
        path: '^finweave-backend/src/modules/privacy/',
      },
      to: {
        path: '^finweave-backend/src/modules/(?:identity|ledger|market|ingestion|planning|commerce|automation|assistant|notification|ops)/',
      },
    },
    {
      name: 'R7-web-no-backend',
      comment: 'Frontend finweave-web must never import finweave-backend (code-structure.md R7).',
      severity: 'warn',
      from: {
        path: '^finweave-web/',
      },
      to: {
        path: '^finweave-backend/',
      },
    },
    {
      name: 'R8-automation-no-assistant',
      comment: 'Automation (Agent Wallet) must never import assistant (code-structure.md R8).',
      severity: 'warn',
      from: {
        path: '^finweave-backend/src/modules/automation/',
      },
      to: {
        path: '^finweave-backend/src/modules/assistant/',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: ['node_modules', '_archive', 'dist', 'dist-admin'],
    },
    exclude: {
      path: ['^finweave-backend/tests/', '^finweave-web/tests/', '\\.test\\.'],
    },
    tsConfig: {
      fileName: 'finweave-backend/tsconfig.json',
    },
  },
};
