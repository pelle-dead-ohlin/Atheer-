import type { RequestHandler } from "express";
import type { GenerateContentParameters, GenerateContentResponse, GoogleGenAI } from "@google/genai";

export type Gemini = Pick<GoogleGenAI, "models">;

const MODEL = "gemini-3-flash-preview";
const BUSY = [500, 503];

/**
 * Asks Gemini, and once more if it was busy or `read` found nothing usable in the answer.
 * Gives back nothing if that did not help either. `what` is for the log.
 */
export async function askGemini<T>(
  ai: Gemini, what: string, question: Omit<GenerateContentParameters, "model">, read: (answer: GenerateContentResponse) => T | undefined,
): Promise<T | undefined> {
  for (let tries = 1; tries <= 2; tries++) {
    let answer: GenerateContentResponse;
    try {
      answer = await ai.models.generateContent({ model: MODEL, ...question });
    } catch (error: any) {
      console.error(`Gemini ${what} Error:`, error);
      if (BUSY.includes(error?.status)) continue;
      return undefined;
    }
    const found = read(answer);
    if (found !== undefined) return found;
    console.error(`Gemini ${what}: nothing usable in the answer:`, answer?.candidates?.[0]?.finishReason);
  }
  return undefined;
}

/** What was asked for as JSON, or nothing if it isn't that */
export function readJson(answer: GenerateContentResponse): any {
  const text = answer?.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || "").join("");
  try {
    return JSON.parse(text || "null") ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * This server sleeps when nobody has asked anything for a while, and takes seconds to start. The page wakes it as soon
 * as someone opens the conversation, and by the time they have said something it is ready.
 */
export const wake: RequestHandler = (req, res, next) => (req.body?.wake === true ? res.sendStatus(204) : next());
