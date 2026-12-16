import { BadRequestError } from '../../../exceptions/AppError';
import { generateGeminiResponse } from '../../../utils/geminiChat';
import { buildChatPrompt } from './ChatPrompt';

export interface ChatbotQuestionPayload {
  question: string;
}

export interface ChatbotAnswerResponse {
  answer: string;
}

export class ChatbotService {
  async askQuestion(payload: ChatbotQuestionPayload): Promise<ChatbotAnswerResponse> {
    const question = payload.question?.trim();
    if (!question) {
      throw new BadRequestError('question is required');
    }

    const prompt = buildChatPrompt(question);
    const answer = await generateGeminiResponse(prompt);

    return { answer };
  }
}
