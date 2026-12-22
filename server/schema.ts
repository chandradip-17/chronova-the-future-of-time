import { z } from 'zod';
import { isValidZone } from '../src/core/time.js';

const zone = z.string().max(64).refine(isValidZone, 'Unknown time zone');
const instant = z.number().finite().min(0).max(4_102_444_800_000);
const city = z.object({
  id: z.string().max(80), name: z.string().max(80), country: z.string().max(120), zone,
  lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180), approximate: z.boolean().optional(),
});

/** Everything the browser may send. Sizes are capped so a request cannot run up a bill. */
export const AssistantRequest = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().min(1).max(4000) })).min(1).max(20)
    .refine((m) => m[0]?.role === 'user' && m.at(-1)?.role === 'user', 'A conversation must start and end with the user'),
  context: z.object({
    home: city,
    cities: z.array(city).max(40),
    hour12: z.boolean(),
    events: z.array(z.object({ id: z.string().max(80), title: z.string().max(200), start: instant, end: instant })).max(50),
    tasks: z.array(z.object({
      id: z.string().max(80), title: z.string().max(200), priority: z.enum(['high', 'normal', 'low']), done: z.boolean(), due: instant.nullish(),
    })).max(50),
    focusMin: z.number().int().min(5).max(180),
    breakMin: z.number().int().min(1).max(60),
  }),
});
export type AssistantRequest = z.infer<typeof AssistantRequest>;
