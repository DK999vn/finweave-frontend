import { config } from 'zod/v4/core';

// Configure Zod before app schemas are imported so browsers never probe for eval.
config({ jitless: true });
