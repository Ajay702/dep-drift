import { compareVersions, isStable } from '../semver.js';
import type { Timeline } from '../types.js';

const escapeGo = (value: string) => value.replace(/[A-Z]/g, (c) => '!' + c.toLowerCase());

export async function fetchGoTimeline(name: string, pin?: string | null): Promise<Timeline | null> {
  const base = `https://proxy.golang.org/${escapeGo(name)}/@v`;
  const list = await fetch(`${base}/list`);
  if (list.status === 404 || list.status === 410) return null;
  if (!list.ok) throw new Error(`Go proxy: ${list.status}`);

  const tags = new Set((await list.text()).trim().split(/\s+/));
  // Pseudo-versions are available via .info but omitted from the tag list.
  if (pin) tags.add(pin);
  const releases = [...tags].filter((v) => /^v\d+\.\d+\.\d+[-+.\w]*$/.test(v));
  const versions = new Map<string, Date>();
  // Several dependencies are already being checked in parallel.
  for (let i = 0; i < releases.length; i += 3) {
    await Promise.all(releases.slice(i, i + 3).map(async (version) => {
      const res = await fetch(`${base}/${escapeGo(version)}.info`);
      if (res.status === 404 || res.status === 410) return;
      if (!res.ok) throw new Error(`Go proxy: ${res.status}`);
      const { Time } = (await res.json()) as { Time: string };
      const date = new Date(Time);
      if (Number.isFinite(date.getTime())) versions.set(version, date);
    }));
  }

  const latest = [...versions.keys()].filter(isStable).sort(compareVersions).at(-1) ?? null;
  return { versions, latest };
}
