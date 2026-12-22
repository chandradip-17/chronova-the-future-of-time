import type { Action, Block } from '../core/assistant';
import { createStore } from './store';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  blocks: Block[];
  actions: Action[];
  engine?: 'device' | 'claude';
  /** Still being written. */
  pending?: boolean;
  error?: boolean;
}

export const assistantOpen = createStore(false);
export const chatStore = createStore<ChatMessage[]>([]);
/** Which engine the person chose. Claude is only used while the server offers it. */
export const engineStore = createStore<'device' | 'claude'>('claude', {
  key: 'engine', revive: (raw) => (raw === 'device' ? 'device' : 'claude'),
});
