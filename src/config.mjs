import { open, readFile, rename, rm, stat } from 'node:fs/promises';

const directOpenAI = 'base_url = "https://opencode.ai/inference/go/openai/v1"';
const directAnthropic = 'base_url = "https://opencode.ai/inference/go/anthropic"';
const localOpenAI = 'base_url = "http://127.0.0.1:41841/inference/go/openai/v1"';
const localAnthropic = 'base_url = "http://127.0.0.1:41841/inference/go/anthropic"';

export function inspectOpenCodeConfig(content) {
  const directEndpoints = [directOpenAI, directAnthropic];
  const direct = directEndpoints.some((endpoint) => content.includes(endpoint));
  return { ready: content.includes(localOpenAI) && !direct };
}

export function repairOpenCodeConfig(content) {
  const replacements = [
    [directOpenAI, localOpenAI],
    [directAnthropic, localAnthropic],
  ];
  let repaired = content;
  let count = 0;
  for (const [current, replacement] of replacements) {
    count += repaired.split(current).length - 1;
    repaired = repaired.replaceAll(current, replacement);
  }
  if (count === 0 && !inspectOpenCodeConfig(repaired).ready) {
    throw new Error('OpenCode provider base_url not found');
  }
  return { content: repaired, replacements: count };
}

async function writeAtomically(configPath, content) {
  const temporaryPath = `${configPath}.${process.pid}.tmp`;
  const metadata = await stat(configPath);
  try {
    const handle = await open(temporaryPath, 'wx', metadata.mode);
    await handle.writeFile(content, 'utf8');
    await handle.sync();
    await handle.close();
    await rename(temporaryPath, configPath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}

export async function repairConfigFile(configPath) {
  const content = await readFile(configPath, 'utf8');
  const result = repairOpenCodeConfig(content);
  if (result.replacements === 0) return { changed: false, replacements: 0 };
  await writeAtomically(configPath, result.content);
  return { changed: true, replacements: result.replacements };
}
