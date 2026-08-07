export async function fetchCratesDate(name: string, version: string): Promise<Date | null> {
  const url = `https://crates.io/api/v1/crates/${encodeURIComponent(name)}/${version}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'dep-drift (https://github.com/dep-drift/dep-drift)',
    },
  });

  if (!res.ok) return null;

  const data = (await res.json()) as { version?: { created_at?: string } };
  const createdAt = data.version?.created_at;
  if (!createdAt) return null;

  return new Date(createdAt);
}
