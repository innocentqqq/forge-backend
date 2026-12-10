import type { AiDesignSpec, AiModelEngine } from '@forge/types';
import {
  compileDesignToTriangles,
  encodeBinaryStl,
  slugifyModelName,
  validateAndNormalizeDesignSpec,
} from './geometry.ts';
import { generateParametricSpec } from './parametric-fallback.ts';

export interface AiProviderConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  groqApiKey?: string;
  groqModel?: string;
  openRouterApiKey?: string;
  openRouterModel?: string;
  fetchImpl?: typeof fetch;
}

export interface GeneratedStlArtifact {
  fileName: string;
  stlBytes: Uint8Array;
  design: AiDesignSpec;
  engine: AiModelEngine;
  assistantMessage: string;
}

const SYSTEM_PROMPT = `You are Forge's 3D Printing CAD Design Agent.
Convert the user's request into a valid, 3D-printable parametric JSON design spec composed of solid closed primitives in millimetres (mm).

Coordinate system:
- Z is UP. Z = 0 is the flat printer build plate.
- Center the object near X = 0, Y = 0.
- Parts MUST overlap by 0.5–2 mm where they join so the final model prints as one connected solid (no floating disconnected pieces).
- Keep total dimensions realistic for desktop FDM printing (typically 30–160 mm unless the user specifies exact mm).
- Every wall/thickness should be at least 2.5 mm so it prints reliably.

Allowed part types (1 to 24 parts):
1. {"type":"box","width":number,"depth":number,"height":number,"position":[x,y,z],"rotation":[rx,ry,rz]}
2. {"type":"cylinder","radiusBottom":number,"radiusTop":number,"height":number,"segments":number,"position":[x,y,z],"rotation":[rx,ry,rz]}
   (use radiusTop=0 for cones/pyramids, segments=6 for hexagons, segments=4 for square pyramids, segments=24-32 for smooth cylinders)
3. {"type":"tube","outerRadius":number,"innerRadius":number,"height":number,"segments":number,"position":[x,y,z],"rotation":[rx,ry,rz]}
   (hollow cylinder for cups, vases, pen holders, rings, bezels — remember to add a solid bottom cylinder if it's a container!)
4. {"type":"sphere","radius":number,"segments":number,"position":[x,y,z]}
5. {"type":"torus","majorRadius":number,"minorRadius":number,"position":[x,y,z],"rotation":[rx,ry,rz]}
   (handles, keychain loops, rings; rotation is in degrees)
6. {"type":"wedge","width":number,"depth":number,"height":number,"position":[x,y,z],"rotation":[rx,ry,rz]}
   (right-triangular ramp with vertical back at +Y and slope facing -Y/+Z; ideal for phone stands, brackets, doorstops)

Return ONLY a JSON object with this exact schema (no markdown fences, no commentary outside JSON):
{
  "name": "Short Descriptive Title",
  "summary": "1-2 concise sentences describing the design, key features, and approximate mm dimensions.",
  "parts": [ ... ]
}`;

function buildUserMessage(
  prompt: string,
  targetSizeMm?: number,
  previousSpec?: AiDesignSpec,
): string {
  const lines: string[] = [];
  if (previousSpec) {
    lines.push('Current 3D design JSON to modify:');
    lines.push(JSON.stringify(previousSpec));
    lines.push('');
    lines.push(`User refinement request: ${prompt}`);
  } else {
    lines.push(`Create a 3D-printable model for: ${prompt}`);
  }
  if (typeof targetSizeMm === 'number' && Number.isFinite(targetSizeMm)) {
    lines.push(`Target overall largest dimension: approximately ${Math.round(targetSizeMm)} mm.`);
  }
  return lines.join('\n');
}

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1]!.trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Model response did not contain valid JSON');
  }
}

const DEFAULT_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
] as const;

const DEFAULT_GROQ_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
] as const;

const DEFAULT_OPENROUTER_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
] as const;

const REQUEST_TIMEOUT_MS = 18_000;

function createTimeoutSignal(timeoutMs: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
}

function buildModelCandidates(override: string | undefined, defaults: readonly string[]): string[] {
  const candidates: string[] = [];
  const trimmed = override?.trim();
  if (trimmed) {
    candidates.push(trimmed);
  }
  for (const model of defaults) {
    if (!candidates.includes(model)) {
      candidates.push(model);
    }
  }
  return candidates;
}

async function callGemini(
  apiKey: string,
  model: string,
  userMessage: string,
  fetchImpl: typeof fetch,
): Promise<AiDesignSpec> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: createTimeoutSignal(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: userMessage }] }],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Gemini API (${model}) failed (${response.status}): ${body.slice(0, 180)}`);
  }
  const payload = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const answerParts = parts.filter((part) => !part.thought && typeof part.text === 'string');
  const text = (answerParts.length > 0 ? answerParts : parts)
    .map((part) => part.text ?? '')
    .join('\n')
    .trim();
  if (!text) {
    throw new Error(`Gemini (${model}) returned an empty response`);
  }
  return validateAndNormalizeDesignSpec(extractJsonObject(text));
}

async function callOpenAiCompatible(
  url: string,
  apiKey: string,
  model: string,
  userMessage: string,
  fetchImpl: typeof fetch,
  extraHeaders: Record<string, string> = {},
): Promise<AiDesignSpec> {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    signal: createTimeoutSignal(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      model,
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
    }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`AI provider (${model}) failed (${response.status}): ${body.slice(0, 180)}`);
  }
  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = payload.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error(`AI provider (${model}) returned an empty response`);
  }
  return validateAndNormalizeDesignSpec(extractJsonObject(text));
}

/**
 * Generates a watertight binary STL file from a natural-language prompt using
 * a free-tier LLM API (Gemini, Groq, or OpenRouter) when configured, with an
 * automatic parametric CAD fallback so the workflow always produces a valid STL.
 */
export async function generateAiStlModel(
  input: {
    prompt: string;
    targetSizeMm?: number;
    previousSpec?: AiDesignSpec;
  },
  config: AiProviderConfig = {},
): Promise<GeneratedStlArtifact> {
  const prompt = input.prompt.trim();
  if (prompt.length < 3) {
    throw new Error('Please describe the 3D model you want to generate (at least 3 characters).');
  }

  const fetchImpl = config.fetchImpl ?? fetch;
  const userMessage = buildUserMessage(prompt, input.targetSizeMm, input.previousSpec);

  let design: AiDesignSpec | null = null;
  let engine: AiModelEngine = 'parametric';
  let fallbackReason = '';

  if (config.geminiApiKey?.trim()) {
    const apiKey = config.geminiApiKey.trim();
    for (const model of buildModelCandidates(config.geminiModel, DEFAULT_GEMINI_MODELS)) {
      try {
        design = await callGemini(apiKey, model, userMessage, fetchImpl);
        engine = 'gemini';
        break;
      } catch (err) {
        fallbackReason = err instanceof Error ? err.message : 'Gemini request failed';
      }
    }
  }

  if (!design && config.groqApiKey?.trim()) {
    const apiKey = config.groqApiKey.trim();
    for (const model of buildModelCandidates(config.groqModel, DEFAULT_GROQ_MODELS)) {
      try {
        design = await callOpenAiCompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          apiKey,
          model,
          userMessage,
          fetchImpl,
        );
        engine = 'groq';
        break;
      } catch (err) {
        fallbackReason = err instanceof Error ? err.message : 'Groq request failed';
      }
    }
  }

  if (!design && config.openRouterApiKey?.trim()) {
    const apiKey = config.openRouterApiKey.trim();
    for (const model of buildModelCandidates(config.openRouterModel, DEFAULT_OPENROUTER_MODELS)) {
      try {
        design = await callOpenAiCompatible(
          'https://openrouter.ai/api/v1/chat/completions',
          apiKey,
          model,
          userMessage,
          fetchImpl,
          { 'HTTP-Referer': 'https://forge.app', 'X-Title': 'Forge 3D Designer' },
        );
        engine = 'openrouter';
        break;
      } catch (err) {
        fallbackReason = err instanceof Error ? err.message : 'OpenRouter request failed';
      }
    }
  }

  if (!design) {
    if (fallbackReason) {
      console.warn('[forge-ai] Falling back to parametric designer:', fallbackReason);
    }
    design = validateAndNormalizeDesignSpec(generateParametricSpec(prompt, input.previousSpec));
    engine = 'parametric';
  }

  const triangles = compileDesignToTriangles(design, input.targetSizeMm);
  const stlBytes = encodeBinaryStl(triangles, `Forge AI: ${design.name}`);
  const fileName = slugifyModelName(design.name);

  const assistantMessage =
    engine === 'parametric' && fallbackReason
      ? `${design.summary} (AI API unavailable right now; built with the built-in parametric designer.)`
      : design.summary;

  return {
    fileName,
    stlBytes,
    design,
    engine,
    assistantMessage,
  };
}
