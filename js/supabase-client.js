import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  COLLEGES,
  COLLEGE_COORDS,
  FALLBACK_FEE_SETTINGS,
  FALLBACK_STORES,
  isSupabaseConfigured
} from './config.js';

let clientPromise = null;

export async function getSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (!clientPromise) {
    clientPromise = import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm')
      .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
  }
  return clientPromise;
}

export async function getCurrentUser() {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user ?? null;
}

export async function getCurrentProfile(userId) {
  const supabase = await getSupabase();
  if (!supabase || !userId) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, phone, default_college, role, is_shopper, shopper_bank_name, shopper_qr_path, is_active')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return data;
}

export async function requireAuth(nextPath) {
  if (!isSupabaseConfigured()) return { configured: false, user: null, supabase: null };
  const supabase = await getSupabase();
  const user = await getCurrentUser();
  if (!user) {
    const safeTarget = encodeURIComponent(nextPath || 'orders.html');
    window.location.href = `login.html?next=${safeTarget}`;
    return { configured: true, user: null, supabase };
  }
  return { configured: true, user, supabase };
}

export async function signOut() {
  const supabase = await getSupabase();
  if (supabase) {
    await supabase.auth.signOut();
  }
  window.location.href = 'index.html';
}

export async function fetchStoresAndFees() {
  if (!isSupabaseConfigured()) {
    return {
      stores: FALLBACK_STORES,
      feeSettings: FALLBACK_FEE_SETTINGS,
      source: 'sample'
    };
  }

  const supabase = await getSupabase();
  let storesRes = await supabase
    .from('stores')
    .select('id, name, category, address, sample_distance_km, lat, lng, image_url')
    .eq('is_active', true)
    .order('name', { ascending: true });

  // Graceful fallback if migration 003 (lat/lng columns) has not been run yet
  if (storesRes.error && /lat|lng|column/i.test(storesRes.error.message || '')) {
    storesRes = await supabase
      .from('stores')
      .select('id, name, category, address, sample_distance_km, image_url')
      .eq('is_active', true)
      .order('name', { ascending: true });
  }

  const feesRes = await supabase
    .from('fee_settings')
    .select('base_fee, rate_per_km')
    .eq('id', 1)
    .single();

  if (storesRes.error) throw storesRes.error;
  if (feesRes.error) throw feesRes.error;

  return {
    stores: storesRes.data || [],
    feeSettings: {
      base_fee: Number(feesRes.data.base_fee),
      rate_per_km: Number(feesRes.data.rate_per_km),
      isSample: false
    },
    source: 'supabase'
  };
}

function buildFallbackColleges() {
  return COLLEGES.map((name, idx) => ({
    id: `sample-college-${idx}`,
    name,
    lat: COLLEGE_COORDS[name]?.lat ?? null,
    lng: COLLEGE_COORDS[name]?.lng ?? null,
    is_active: true,
    isSample: true
  }));
}

export async function runAutoCompleteSweep(supabase) {
  if (!supabase) return 0;
  try {
    const { data, error } = await supabase.rpc('auto_complete_delivered_orders');
    if (error) return 0;
    return Number.isFinite(Number(data)) ? Number(data) : 0;
  } catch {
    return 0;
  }
}

export async function fetchColleges() {
  if (!isSupabaseConfigured()) {
    return { colleges: buildFallbackColleges(), source: 'sample' };
  }

  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('colleges')
    .select('id, name, lat, lng, is_active')
    .eq('is_active', true)
    .order('name', { ascending: true });

  // Graceful fallback if migration 004 (colleges table) has not been run yet
  if (error) {
    if (/colleges|does not exist|schema cache|relation/i.test(error.message || '')) {
      return { colleges: buildFallbackColleges(), source: 'sample' };
    }
    throw error;
  }

  return { colleges: data || [], source: 'supabase' };
}
