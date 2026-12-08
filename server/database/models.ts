import { AiConversation, AiMemory, AiMessage, AiRequest, AiRateLimitBucket, AiRateLimitReservation } from '@db3.ai/app/ai';
import { Design } from '../models/Design';

/** Every model with a table. The framework writes migrations from this list. */
export const models = [Design, AiConversation, AiRateLimitBucket, AiRequest, AiMessage, AiRateLimitReservation, AiMemory];
