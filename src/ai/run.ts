import { InferenceSource, type Schema } from 'firebase/ai';
import { validatePacket, type CloudPacket } from '../core/packet';
import { CloudDisabledError } from './errors';
import { getCloudModel, getLocalModel } from './firebase';
import { loadRuntimeConfig } from './remoteConfig';
import { appendLog, type RanOn } from './routingLog';

export interface RunResult<T> { data: T; inferenceSource: RanOn; latencyMs: number; bytesOut: number; dataBytes: number; fixedBytes: number }

const toRanOn = (s: unknown): RanOn | 'unknown' => (s === InferenceSource.ON_DEVICE ? 'on_device' : s === InferenceSource.IN_CLOUD ? 'in_cloud' : 'unknown');
const enc = (s: string) => new TextEncoder().encode(s).length;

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
  appendLog({ step, ranOn: 'on_device', latencyMs, bytesOut: 0, dataBytes: 0, kind: 'call' });
  console.info(`[Ledger Zero] ${step} (one prompt; includes the SDK's session create): ${latencyMs} ms (on this laptop, 0 bytes sent)`);
  return { data, inferenceSource: 'on_device', latencyMs, bytesOut: 0, dataBytes: 0, fixedBytes: 0 };
}

/** Everything a cloud request contains. Fixed parts (instruction, system, schema) contain nothing about the user. */
export interface CloudRequest { step: string; system: string; instruction: string; schema: Schema }
export interface RequestParts { system: string; prompt: string; schemaJson: string; packetJson: string; dataBytes: number; fixedBytes: number; totalBytes: number }

export function requestParts(req: CloudRequest, packet: CloudPacket): RequestParts {
  const packetJson = JSON.stringify(packet);
  const prompt = `${req.instruction}\n\nAnonymous totals (JSON):\n${packetJson}`;
  const schemaJson = JSON.stringify(req.schema);
  const totalBytes = enc(prompt) + enc(req.system) + enc(schemaJson);
  const dataBytes = enc(packetJson);
  return { system: req.system, prompt, schemaJson, packetJson, dataBytes, fixedBytes: totalBytes - dataBytes, totalBytes };
}

/**
 * Cloud call. The ONLY thing sent is the validated anonymous packet plus fixed instructions.
 * The payload guard runs here, immediately before sending.
 */
export async function runCloud<T>(req: CloudRequest & { packet: CloudPacket; merchants: string[]; validate: (raw: unknown) => T }): Promise<RunResult<T>> {
  const cfg = await loadRuntimeConfig();
  if (!cfg.cloud_enabled) throw new CloudDisabledError();
  const packet = validatePacket(req.packet, req.merchants); // throws PayloadGuardError, nothing sent
  const parts = requestParts(req, packet);
  const model = getCloudModel(cfg.cloud_model, req.system, req.schema);
  const t0 = performance.now();
  const result = await model.generateContent(parts.prompt);
  const latencyMs = Math.round(performance.now() - t0);
  const src = toRanOn(result.response.inferenceSource);
  const data = req.validate(parseJson(result.response.text()));
  const ranOn: RanOn = src === 'unknown' ? 'in_cloud' : src;
  appendLog({ step: req.step, ranOn, latencyMs, bytesOut: parts.totalBytes, dataBytes: parts.dataBytes, kind: 'call' });
  return { data, inferenceSource: ranOn, latencyMs, bytesOut: parts.totalBytes, dataBytes: parts.dataBytes, fixedBytes: parts.fixedBytes };
}
