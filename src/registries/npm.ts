export async function fetchNpmDate(name: string, version: string): Promise<Date | null> {
  const url = `https://registry.npmjs.org/${name}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      // Prefer abbreviated metadata — smaller payload
      'Accept-Encoding': 'gzip',
    },
  });

  if (!res.ok) return null;

  const data = (await res.json()) as { time?: Record<string, string> };
  if (!data.time) return null;

  // Exact match first
  if (data.time[version]) {
    return new Date(data.time[version]);
  }

  // Fuzzy match: find closest version with same major.minor
  const [major, minor] = version.split('.');
  const prefix = `${major}.${minor}.`;
  const candidates = Object.keys(data.time)
    .filter((v) => v.startsWith(prefix) && v !== 'created' && v !== 'modified')
    .sort((a, b) => new Date(data.time![a]).getTime() - new Date(data.time![b]).getTime());

  if (candidates.length > 0) {
    // Use the earliest version in that minor range as a conservative estimate
    return new Date(data.time[candidates[0]]);
  }

  // Broader fallback: find closest version with same major
  const majorPrefix = `${major}.`;
  const majorCandidates = Object.keys(data.time)
    .filter((v) => v.startsWith(majorPrefix) && v !== 'created' && v !== 'modified')
    .sort((a, b) => {
      const diffA = Math.abs(new Date(data.time![a]).getTime() - estimateTargetDate(version, data.time!));
      const diffB = Math.abs(new Date(data.time![b]).getTime() - estimateTargetDate(version, data.time!));
      return diffA - diffB;
    });

  if (majorCandidates.length > 0) {
    return new Date(data.time[majorCandidates[0]]);
  }

  return null;
}

function estimateTargetDate(version: string, time: Record<string, string>): number {
  // Use the 'modified' field or latest known version as a reference point
  const modified = time['modified'];
  if (modified) return new Date(modified).getTime();
  return Date.now();
}
