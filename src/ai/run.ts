import { InferenceSource, Schema } from 'firebase/ai';
import { validatePacket, type CloudPacket } from '../core/packet';
import { CloudDisabledError } from './errors';
import { getCloudModel, getLocalModel } from './firebase';
import { loadRuntimeConfig } from './remoteConfig';
import { appendLog, type RanOn } from './routingLog';

export interface RunResult<T> { data: T; inferenceSource: RanOn; latencyMs: number; bytesOut: number }

const toRanOn = (s: unknown): RanOn | 'unknown' => (s === InferenceSource.ON_DEVICE ? 'on_device' : s === InferenceSource.IN_CLOUD ? 'in_cloud' : 'unknown');

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(t);
}

/**
 * Single-turn on-device call (Gemini Nano). Throws if it did not run on the device. Nothing leaves the laptop: bytesOut is 0.
 * `prompt` may contain merchant names; it never leaves the browser.
 */
export async function runLocal<T>(step: string, prompt: string, jsonSchema: object, validate: (raw: unknown) => T): Promise<RunResult<T>> {
  const model = getLocalModel(jsonSchema);
  const t0 = performance.now();
  const result = await model.generateContent(prompt);
  const latencyMs = Math.round(performance.now() - t0);
  const src = toRanOn(result.response.inferenceSource);
  if (src !== 'on_device') throw new Error('Refusing result: the call did not report running on this device.');
  const data = validate(parseJson(result.response.text()));
  appendLog({ step, ranOn: 'on_device', latencyMs, bytesOut: 0 });
  return { data, inferenceSource: 'on_device', latencyMs, bytesOut: 0 };
}

/**
 * Cloud call. The ONLY thing sent is the validated anonymous packet plus fixed instructions.
 * The payload guard runs here, immediately before sending.
 */
export async function runCloud<T>(opts: {
  step: string; packet: CloudPacket; merchants: string[]; system: string; instruction: string;
  schema: Schema; validate: (raw: unknown) => T;
}): Promise<RunResult<T>> {
  const cfg = await loadRuntimeConfig();
  if (!cfg.cloud_enabled) throw new CloudDisabledError();
  const packet = validatePacket(opts.packet, opts.merchants); // throws PayloadGuardError, nothing sent
  const prompt = `${opts.instruction}\n\nAnonymous totals (JSON):\n${JSON.stringify(packet)}`;
  const bytesOut = new TextEncoder().encode(prompt + opts.system).length;
  const model = getCloudModel(cfg.cloud_model, opts.system, opts.schema);
  const t0 = performance.now();
  const result = await model.generateContent(prompt);
  const latencyMs = Math.round(performance.now() - t0);
  const src = toRanOn(result.response.inferenceSource);
  const data = opts.validate(parseJson(result.response.text()));
  appendLog({ step: opts.step, ranOn: src === 'unknown' ? 'in_cloud' : src, latencyMs, bytesOut });
  return { data, inferenceSource: src === 'unknown' ? 'in_cloud' : src, latencyMs, bytesOut };
}
