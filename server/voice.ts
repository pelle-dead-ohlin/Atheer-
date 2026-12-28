import type { RequestHandler } from "express";
import type { Gemini } from "./gemini";

const MODEL = "gemini-3.8-flash-tts";
const VOICE = "Zephyr"; // Zephyr is versatile
const MAX_CHARS = 4000;

export const canSay = (text: unknown): text is string => typeof text === "string" && text.trim() !== "" && text.length <= MAX_CHARS;

/** What to ask Gemini for Atheer's voice */
export const speech = (text: string) => ({
  model: MODEL,
  contents: [{ parts: [{ text }] }],
  config: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
});

/**
 * Atheer's voice, passed on in pieces while it is still being made. Making it takes seconds, and this way the page
 * can start to speak after the first one. Streamed, Gemini gives raw sound, and the type says at which rate.
 */
export const voiceRoute = (ai: Gemini): RequestHandler => async (req, res) => {
  const { text } = req.body || {};
  if (!canSay(text)) return res.status(400).json({ error: "Text is missing or too long" });

  const gone = new AbortController();
  res.on("close", () => gone.abort()); // finished, or nobody is listening any more
  try {
    const { config, ...question } = speech(text);
    const answers = await ai.models.generateContentStream({ ...question, config: { ...config, abortSignal: gone.signal } });
    for await (const answer of answers) {
      for (const { inlineData } of answer.candidates?.[0]?.content?.parts || []) {
        if (!inlineData?.data) continue;
        if (!res.headersSent) res.set({ "Content-Type": inlineData.mimeType || "audio/l16;rate=24000", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
        res.write(Buffer.from(inlineData.data, "base64"));
      }
    }
    if (res.headersSent) return res.end();
    console.error("Voice Error: no audio in response");
  } catch (error) {
    if (gone.signal.aborted) return;
    console.error("Voice Error:", error);
    if (res.headersSent) return res.destroy(); // so that the page knows that something is missing
  }
  res.status(502).json({ error: "Failed to generate speech" });
};
