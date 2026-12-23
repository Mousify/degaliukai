import { NextResponse } from 'next/server';
import { fetchWithRetry } from '@/lib/utils';

export const revalidate = 1800; // 30 minutes

export async function GET() {
  const nowIso = new Date().toISOString();

  const [dsRes, pkRes, chainsRes, citiesRes] = await Promise.allSettled([
    fetchWithRetry(
      'https://degalusekimas.lt/api/stats',
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
        },
        next: { revalidate: 1800 }
      },
      1,
      250,
      7000
    ),
    fetchWithRetry(
      'https://www.pigiausiaskuras.lt/wp-json/pigiausiaskuras/v1/averages',
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
        },
        next: { revalidate: 1800 }
      },
      1,
      250,
      7000
    ),
    fetchWithRetry(
      'https://www.degalukainos.lt/api/chains',
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
        },
        next: { revalidate: 3600 }
      },
      1,
      250,
      7000
    ),
    fetchWithRetry(
      'https://www.degalukainos.lt/api/cities',
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
        },
        next: { revalidate: 3600 }
      },
      1,
      250,
      7000
    )
  ]);

  let degalusekimas: any = null;
  let pigiausiaskuras: any = null;
  let degalukainosChains: any = null;
  let degalukainosCities: any = null;

  if (dsRes.status === 'fulfilled' && dsRes.value.ok) {
    try {
      degalusekimas = await dsRes.value.json();
    } catch {
      degalusekimas = null;
    }
  }

  if (pkRes.status === 'fulfilled' && pkRes.value.ok) {
    try {
      const json = await pkRes.value.json();
      pigiausiaskuras = json?.data || null;
    } catch {
      pigiausiaskuras = null;
    }
  }

  if (chainsRes.status === 'fulfilled' && chainsRes.value.ok) {
    try {
      const json = await chainsRes.value.json();
      degalukainosChains = json?.data || null;
    } catch {
      degalukainosChains = null;
    }
  }

  if (citiesRes.status === 'fulfilled' && citiesRes.value.ok) {
    try {
      const json = await citiesRes.value.json();
      degalukainosCities = json?.data || null;
    } catch {
      degalukainosCities = null;
    }
  }

  return NextResponse.json({
    updatedAt: nowIso,
    sources: {
      degalusekimas,
      pigiausiaskuras,
      degalukainosChains,
      degalukainosCities
    }
  });
}
