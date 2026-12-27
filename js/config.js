// CampusCart configuration
// Replace the two placeholders below with your Supabase Project URL and anon/publishable key.
// NEVER paste a service_role or secret key into this file.

export const SUPABASE_URL = 'https://xsnhlbnjcoqyewssdlnw.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_v8BO6uOt5dkR4rkBX9i08g_PDZruo_h';

export const COLLEGES = [
  'Kolej Kediaman Tun Dr. Ismail',
  'Kolej Kediaman Tun Fatimah',
  'Kolej Kediaman Tun Syed Nasir',
  'Kolej Kediaman Perwira',
  'Kolej Kediaman Bestari',
  'Taman Universiti (Off-Campus)',
  'Pekan Parit Raja (Off-Campus)',
  'Taman Manis (Off-Campus)'
];

// Approximate UTHM Parit Raja coordinates used for OSRM road-distance routing
export const COLLEGE_COORDS = {
  'Kolej Kediaman Tun Dr. Ismail': { lat: 1.8624, lng: 103.0901 },
  'Kolej Kediaman Tun Fatimah': { lat: 1.8636, lng: 103.0888 },
  'Kolej Kediaman Tun Syed Nasir': { lat: 1.8615, lng: 103.0924 },
  'Kolej Kediaman Perwira': { lat: 1.8685, lng: 103.0815 },
  'Kolej Kediaman Bestari': { lat: 1.8662, lng: 103.0772 },
  'Taman Universiti (Off-Campus)': { lat: 1.8648, lng: 103.0748 },
  'Pekan Parit Raja (Off-Campus)': { lat: 1.8681, lng: 103.1124 },
  'Taman Manis (Off-Campus)': { lat: 1.8698, lng: 103.1197 }
};

export const STORE_FALLBACK_COORDS = {
  'Mini Mart Siswa': { lat: 1.8586, lng: 103.0846 },
  '99 Speedmart': { lat: 1.8648, lng: 103.0735 },
  'Campus Stationery': { lat: 1.8562, lng: 103.0861 },
  'Koperasi UTHM': { lat: 1.8599, lng: 103.0853 }
};

export const MALAYSIAN_BANKS = [
  'Maybank (MAE / DuitNow)',
  'CIMB Bank',
  'Bank Islam',
  'RHB Bank',
  'Public Bank',
  'Hong Leong Bank',
  'Bank Rakyat',
  "Touch 'n Go eWallet (DuitNow)"
];

export const ITEM_UNITS = [
  'unit',
  'pack',
  'loaf',
  'bottle',
  'carton',
  'kg',
  'g',
  'piece'
];

// Clearly labeled sample fallback values shown only before Supabase is connected.
export const FALLBACK_FEE_SETTINGS = {
  base_fee: 4.00,
  rate_per_km: 0.80,
  isSample: true
};

export const FALLBACK_STORES = [
  {
    id: 'sample-minimart',
    name: 'Mini Mart Siswa',
    category: 'Campus Store',
    address: 'Jalan Universiti, Parit Raja',
    sample_distance_km: 2.40,
    lat: 1.8586,
    lng: 103.0846,
    image_url: 'assets/images/store-minimart.svg',
    isSample: true
  },
  {
    id: 'sample-speedmart',
    name: '99 Speedmart',
    category: 'Off-Campus Grocery',
    address: 'Taman Universiti, Parit Raja',
    sample_distance_km: 5.00,
    lat: 1.8648,
    lng: 103.0735,
    image_url: 'assets/images/store-speedmart.svg',
    isSample: true
  },
  {
    id: 'sample-stationery',
    name: 'Campus Stationery',
    category: 'Student Center',
    address: 'Student Activity Centre, UTHM',
    sample_distance_km: 1.20,
    lat: 1.8562,
    lng: 103.0861,
    image_url: 'assets/images/store-stationery.svg',
    isSample: true
  },
  {
    id: 'sample-koperasi',
    name: 'Koperasi UTHM',
    category: 'Campus Co-op',
    address: 'Blok G, UTHM Parit Raja',
    sample_distance_km: 1.50,
    lat: 1.8599,
    lng: 103.0853,
    image_url: 'assets/images/store-koperasi.svg',
    isSample: true
  }
];

export function isSupabaseConfigured() {
  const url = String(SUPABASE_URL || '').trim();
  const key = String(SUPABASE_ANON_KEY || '').trim();
  return (
    url.startsWith('https://') &&
    !url.startsWith('YOUR_') &&
    key.length > 20 &&
    !key.startsWith('YOUR_')
  );
}
