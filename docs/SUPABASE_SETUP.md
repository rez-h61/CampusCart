# Panduan Setup Supabase (Langkah Demi Langkah)

Ikut 7 langkah ni untuk sambungkan website **CampusCart** ke database PostgreSQL sebenar di Supabase.

## Langkah 1: Pause 1 Projek Lama (Jika Dah Penuh 2 Projek)
1. Buka dashboard Supabase di `https://supabase.com/dashboard`.
2. Pilih satu projek lama yang tak tengah dipakai.
3. Pergi ke **Project Settings** -> **General** -> tekan **Pause project**.
4. Data projek lama tak hilang, cuma sementara tak aktif.

## Langkah 2: Buat Projek CampusCart Baru
1. Tekan **New project**.
2. Namakan projek: `CampusCart`.
3. Pilih **Database Password** yang kuat dan simpan di tempat selamat.
4. Di bahagian **Region**, pilih **Southeast Asia (Singapore)** supaya laju untuk pengguna di Malaysia.
5. Tekan **Create new project** dan tunggu lebih kurang 1 hingga 2 minit sampai siap.

## Langkah 3: Jalankan Skrip Database (`001_initial_schema.sql`)
1. Di menu sebelah kiri Supabase, tekan **SQL Editor** -> **New query**.
2. Buka fail `supabase/migrations/001_initial_schema.sql` dalam folder projek ini.
3. Copy semua isi fail itu, tampal (paste) ke dalam SQL Editor Supabase, dan tekan **Run**.
4. Pastikan keluar status **Success**. Skrip ini akan automatik cipta:
   - 6 table (`profiles`, `stores`, `fee_settings`, `orders`, `order_items`, `receipts`)
   - Row Level Security (RLS) supaya pengguna tak boleh curi tengok data orang lain
   - Fungsi kiraan upah selamat (`create_order_with_items`), batal order (`cancel_pending_order`), dan terima kerja atomik (`accept_order_atomic`)
   - 2 bucket Storage private (`shopper-qr` dan `order-receipts`, had 2MB, gambar sahaja)
   - Data contoh 4 kedai & kadar upah RM 4.00 + RM 0.80/km

## Langkah 4: Semak Tetapan Login (Untuk Mudah Test)
1. Pergi ke **Authentication** -> **Providers** -> **Email**.
2. Untuk ujian pantas semasa demo projek kelas, kau boleh matikan **Confirm email** supaya pelajar yang daftar boleh terus log masuk tanpa buka emel.
3. *(Kalau nak biar hidup pun boleh, website sudah sedia tunjuk mesej suruh semak emel.)*

## Langkah 5: Ambil Project URL & Publishable / Anon Key
1. Pergi ke **Project Settings** -> **API** (atau **API Keys**).
2. Copy **Project URL** (contoh: `https://xxxxxx.supabase.co`).
3. Copy **anon public** key (atau **publishable key** yang bermula dengan `eyJ...` atau `sb_publishable_...`).

> **AMARAN KESELAMATAN:** JANGAN sesekali copy atau tampal **`service_role`** / **secret key** ke dalam fail JavaScript atau GitHub. Kunci itu mempunyai kuasa penuh ke atas seluruh database.

## Langkah 6: Tampal ke Dalam `js/config.js`
Buka `js/config.js` dan gantikan 2 baris ini:

```js
export const SUPABASE_URL = 'https://PROJECT-KAU.supabase.co';
export const SUPABASE_ANON_KEY = 'ANON-KEY-KAU';
```

Simpan fail itu.

## Langkah 7: Test di Laptop & Uji RLS Dengan 2 Akaun
1. Jalankan server tempatan dari dalam folder `CampusCart Project`:
   ```bash
   python3 -m http.server 8000
   ```
2. Buka `http://localhost:8000` di browser.
3. Daftar **Akaun A** (`register.html`), log masuk, buat 1 permintaan di `create-order.html`, dan semak ia muncul di `orders.html`.
4. Cuba log masuk **Akaun B** (guna Incognito tab) dan buka `orders.html`. Akaun B mesti **tidak nampak** order milik Akaun A.
5. Di `account.html` pada Akaun B, pilih 1 bank dan upload 1 gambar QR (PNG/JPG/WEBP <= 2MB) untuk uji **Join as Shopper**.

## Peringatan Sebelum Hari Presentation
Projek Supabase Free Plan akan **auto-pause** kalau tak ada aktiviti selama 7 hari. Sehari sebelum presentation, buka website dan log masuk sekali supaya database kekal aktif.

Juga ingat: sahkan dengan pensyarah sama ada Supabase cloud diterima untuk rubrik Localhost Deployment.

## Langkah 8: Aktifkan Fungsi Shopper & Admin (`002_shopper_and_admin_rpcs.sql`)
Selepas `001_initial_schema.sql` berjaya:
1. Buka **SQL Editor** -> **New query** di Supabase.
2. Copy dan paste semua isi fail `supabase/migrations/002_shopper_and_admin_rpcs.sql`, kemudian tekan **Run**.
3. Skrip ini menambah fungsi selamat untuk **Shopper Jobs**, cadangan barang ganti, muat naik resit (`order-receipts`), pengesahan bayaran QR (`CustomerMarkedPaid` -> `Paid`), dan penyiapan order (`Delivered` -> `Completed`). Data akaun dan QR sedia ada **tidak akan hilang**.

## Langkah 9: Cara Test Sebagai Shopper & Admin
- **Test Customer + Shopper:** Shopper tidak boleh terima order sendiri. Buka **browser biasa** (Akaun A sebagai Customer buat order baru) dan **Incognito** (Akaun B yang sudah aktif Shopper Mode buka `shopper-jobs.html` dan tekan **Accept Job**).
- **Test Admin:** Akaun pelajar biasa tidak boleh naik pangkat sendiri. Untuk jadikan satu akaun sebagai Admin, jalankan arahan ini di **Supabase SQL Editor** (ganti emel dengan emel kau):
  ```sql
  update public.profiles
  set role = 'admin'
  where id = (select id from auth.users where email = 'ai250163@student.uthm.edu.my');
  ```
  Lepas tu refresh website -> menu **Admin** (`admin.html`) akan muncul di bahagian atas dan dalam `account.html`.

## Langkah 10: Aktifkan Jarak Jalan OSRM (`003_road_distance_and_coords.sql`)
1. Buka **SQL Editor** -> **New query** di Supabase.
2. Copy dan paste semua isi fail `supabase/migrations/003_road_distance_and_coords.sql`, kemudian tekan **Run**.
3. Skrip ini menambah koordinat `lat`/`lng` anggaran UTHM Parit Raja pada kedai sedia ada dan membolehkan fungsi `create_order_with_items` menyimpan jarak jalan sebenar dari **OSRM** (had keselamatan 0.1 hingga 30 km).

## Langkah 11: Urus Kolej Kediaman Dari Admin (`004_colleges_table.sql`)
1. Buka **SQL Editor** -> **New query** di Supabase.
2. Copy dan paste semua isi fail `supabase/migrations/004_colleges_table.sql`, kemudian tekan **Run**.
3. Skrip ini mencipta table `colleges` dengan 6 kolej asal UTHM. Selepas itu Admin boleh tambah, edit, nyahaktif, padam, dan paste link Google Maps kolej terus dari tab **Colleges** di `admin.html`.

## Langkah 12: Upload Gambar Kedai Sendiri (`005_store_images_bucket.sql`)
*(Pilihan sahaja: 8 ikon preset sudah terus berfungsi tanpa SQL ini.)*
1. Buka **SQL Editor** -> **New query** di Supabase.
2. Copy dan paste semua isi fail `supabase/migrations/005_store_images_bucket.sql`, kemudian tekan **Run**.
3. Skrip ini mencipta bucket public `store-images` (had 2 MB, PNG/JPG/WEBP, hanya Admin boleh upload/edit/padam).

## Langkah 13: Notifikasi & Mesej Contact Dalam App (`006_notifications_and_messages.sql`)
1. Buka **SQL Editor** -> **New query** di Supabase.
2. Copy dan paste semua isi fail `supabase/migrations/006_notifications_and_messages.sql`, kemudian tekan **Run**.
3. Skrip ini mencipta table `notifications` & `support_messages` bersama trigger automatik apabila order berubah status, resit direkod, bayaran disahkan, barang ganti dicadang/dijawab, atau Admin membalas mesej dari tab **Messages**.

## Langkah 14: Zon Penghantaran Luar Kampus & Alamat Wajib (`007_delivery_zones_scope.sql`)
1. Buka **SQL Editor** -> **New query** di Supabase.
2. Copy dan paste semua isi fail `supabase/migrations/007_delivery_zones_scope.sql`, kemudian tekan **Run**.
3. Skrip ini mengemas kini senarai zon luar kampus Parit Raja (`Taman Universiti`, `Pekan Parit Raja`, `Taman Manis`) dan mewajibkan ruangan alamat / nota penghantaran (3 hingga 300 aksara) semasa menghantar pesanan.

## Langkah 15: Pautan Lokasi Google Maps Wajib Untuk Off-Campus (`008_offcampus_map_link.sql`)
1. Buka **SQL Editor** -> **New query** di Supabase.
2. Copy dan paste semua isi fail `supabase/migrations/008_offcampus_map_link.sql`, kemudian tekan **Run**.
3. Skrip ini menambah kolum `delivery_map_url` pada table `orders` dan mengemas kini fungsi `create_order_with_items` supaya pautan Google Maps (`https://...`) wajib diisi untuk semua pesanan luar kampus (`Off-Campus`). Pautan ini hanya didedahkan kepada shopper selepas mereka menerima pesanan tersebut.

## Langkah 16: Auto-Complete Pesanan Selepas 3 Jam (`009_auto_complete_delivered.sql`)
1. Buka **SQL Editor** -> **New query** di Supabase.
2. Copy dan paste semua isi fail `supabase/migrations/009_auto_complete_delivered.sql`, kemudian tekan **Run**.
3. Skrip ini menambah kolum `delivered_at`, trigger penetapan masa penghantaran, fungsi `auto_complete_delivered_orders()` (dipanggil automatik bila halaman pesanan dibuka, serta dijadualkan setiap 15 minit jika `pg_cron` aktif), dan membenarkan pelanggan tanda bayaran lewat walaupun order sudah auto-complete.
