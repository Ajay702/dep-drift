export async function fetchPypiDate(name: string, version: string): Promise<Date | null> {
  const url = `https://pypi.org/pypi/${encodeURIComponent(name)}/${version}/json`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) return null;

  const data = (await res.json()) as {
    urls?: Array<{ upload_time_iso_8601?: string }>;
  };

  const uploadTime = data.urls?.[0]?.upload_time_iso_8601;
  if (!uploadTime) return null;

  return new Date(uploadTime);
}
