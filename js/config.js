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
  'Off-Campus (Parit Raja)'
];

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
    image_url: 'assets/images/store-minimart.svg',
    isSample: true
  },
  {
    id: 'sample-speedmart',
    name: '99 Speedmart',
    category: 'Off-Campus Grocery',
    address: 'Taman Universiti, Parit Raja',
    sample_distance_km: 5.00,
    image_url: 'assets/images/store-speedmart.svg',
    isSample: true
  },
  {
    id: 'sample-stationery',
    name: 'Campus Stationery',
    category: 'Student Center',
    address: 'Student Activity Centre, UTHM',
    sample_distance_km: 1.20,
    image_url: 'assets/images/store-stationery.svg',
    isSample: true
  },
  {
    id: 'sample-koperasi',
    name: 'Koperasi UTHM',
    category: 'Campus Co-op',
    address: 'Blok G, UTHM Parit Raja',
    sample_distance_km: 1.50,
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
