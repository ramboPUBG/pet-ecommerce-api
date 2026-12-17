const DEFAULT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-2.5-flash';
const FALLBACK_MODELS = (
  process.env.GEMINI_FALLBACK_MODELS || 'gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-3.5-flash'
)
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const GOOGLE_AI_STUDIO_API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_STUDIO_API_KEY;

const RETRYABLE_STATUS_CODES = new Set([404, 429, 500, 502, 503, 504]);
const MODEL_REQUEST_TIMEOUT_MS = 15000;

type GeminiChatResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

const getGoogleAiStudioApiKey = (): string => {
  if (!GOOGLE_AI_STUDIO_API_KEY) {
    throw new Error('GEMINI_API_KEY or GOOGLE_AI_STUDIO_API_KEY is not set');
  }

  return GOOGLE_AI_STUDIO_API_KEY;
};

const buildModelCandidates = (primaryModel: string): string[] => {
  const candidates = [primaryModel, ...FALLBACK_MODELS].map((item) => item.trim()).filter(Boolean);
  return [...new Set(candidates)];
};

const requestGeminiModel = async (
  apiKey: string,
  model: string,
  prompt: string,
  temperature: number,
  maxOutputTokens: number,
): Promise<Response> => {
  return fetch(
    `https://generativelanguage.googleapis.com/v1/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(MODEL_REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature,
          maxOutputTokens,
        },
      }),
    },
  );
};

export const generateGeminiResponse = async (
  prompt: string,
  model = DEFAULT_MODEL,
  temperature = 0.3,
  maxOutputTokens = 512,
): Promise<string> => {
  const normalizedPrompt = prompt.trim();
  if (!normalizedPrompt) {
    return '';
  }

  const apiKey = getGoogleAiStudioApiKey();
  const candidates = buildModelCandidates(model);
  let lastErrorMessage = 'Google AI Studio chat request failed';

  for (let index = 0; index < candidates.length; index++) {
    const candidateModel = candidates[index];
    const hasNextFallback = index < candidates.length - 1;

    try {
      const response = await requestGeminiModel(
        apiKey,
        candidateModel,
        normalizedPrompt,
        temperature,
        maxOutputTokens,
      );

      if (response.ok) {
        const data = (await response.json()) as GeminiChatResponse;
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        return text.trim();
      }

      const errorText = await response.text();
      lastErrorMessage = `Google AI Studio chat request failed (${candidateModel}): ${response.status} ${response.statusText} - ${errorText}`;

      if (!hasNextFallback || !RETRYABLE_STATUS_CODES.has(response.status)) {
        break;
      }
    } catch (error) {
      lastErrorMessage = `Google AI Studio chat request error (${candidateModel}): ${
        error instanceof Error ? error.message : String(error)
      }`;
      if (!hasNextFallback) {
        break;
      }
    }
  }

  throw new Error(lastErrorMessage);
};
