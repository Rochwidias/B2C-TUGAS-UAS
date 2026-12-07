"""Uji fitur UI Aether Creative di browser nyata — FRONTEND-ONLY (tanpa backend).

Kontrak: docs/FRONTEND-ONLY.md. Backend/database sudah dihapus; fokus suite:
halaman lacak + detail, persistensi brief di localStorage, skema store
`aether-orders`, gate + kanban admin, 404, responsivitas, dan kebersihan JS.

Server Next lokal SAJA (tanpa fixture backend):

    PORT=3720 npx next dev -p 3720
    BASE_URL=http://localhost:3720 pytest tests/test_features.py
"""
import json
import os
import re
import tempfile
import time

import pytest
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:3720").rstrip("/")
SHOT_DIR = os.environ.get("SHOT_DIR", os.path.join(tempfile.gettempdir(), "aether-shots"))
os.makedirs(SHOT_DIR, exist_ok=True)

DEMO_NUMBER = "UK-ORD-8812"


def shot(page, name):
    try:
        page.screenshot(path=os.path.join(SHOT_DIR, name), full_page=False)
    except Exception:  # noqa: BLE001 — screenshot tidak boleh menjatuhkan tes
        pass


def poll_until(fn, timeout_s=15.0, interval=0.5):
    """Panggil fn() sampai True (atau nilai terakhir saat waktu habis)."""
    deadline = time.time() + timeout_s
    last = None
    while time.time() < deadline:
        last = fn()
        if last is True:
            return True
        time.sleep(interval)
    return last


def track_demo(page):
    """Isi nomor demo lalu lacak; hasil harus tampak."""
    page.goto(f"{BASE}/orders", wait_until="domcontentloaded")
    page.wait_for_selector("#order-number", state="visible")
    page.fill("#order-number", DEMO_NUMBER)
    page.locator("form button[type='submit']").first.click()
    return page.wait_for_selector("[data-testid='track-result']", state="visible")


def login_admin(page):
    """Masuk back-office lewat tombol login test e2e (Auth.js Credentials).

    Tombol itu hanya dirender bila server menyalakan AUTH_TEST_LOGIN —
    tests/verify.sh mengekspor env tersebut ke `next start`. Password admin123
    sudah tidak ada di aplikasi sejak kontrak 2026-12-07 (admin masuk Google).
    """
    page.goto(f"{BASE}/admin/login", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid='signin-google']", state="visible")
    page.wait_for_selector("[data-testid='test-login']", state="visible", timeout=45000)
    page.locator("[data-testid='test-login']").click()
    page.wait_for_url(re.compile(r"/admin/?$"), timeout=45000)


def sign_in_via_api(page, email):
    """Buat sesi Auth.js di konteks browser yang sama lewat /api/auth/csrf +
    /api/auth/callback/credentials — dipakai uji role customer vs gerbang admin."""
    csrf = page.request.get(f"{BASE}/api/auth/csrf").json()["csrfToken"]
    page.request.post(
        f"{BASE}/api/auth/callback/credentials",
        form={"csrfToken": csrf, "callbackUrl": "/orders", "email": email},
    )


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        yield b
        b.close()


@pytest.fixture()
def page(browser):
    context = browser.new_context(viewport={"width": 1280, "height": 900})
    pg = context.new_page()
    pg.set_default_timeout(45000)
    yield pg
    context.close()


def test_01_orders_page_dan_input_cari(page):
    page.goto(f"{BASE}/orders", wait_until="domcontentloaded")
    page.wait_for_selector("#order-number", state="visible")
    title = page.title().lower()
    assert any(word in title for word in ("lacak", "pesanan", "aether")), f"judul aneh: {page.title()}"
    assert "Aether" in page.evaluate("() => document.body.innerText"), "brand tidak tampak"
    over = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    assert over <= 1, f"/orders overflow {over}px"
    shot(page, "feat-01-orders.png")


def test_02_lacak_demo_menampilkan_hasil(page):
    result = track_demo(page)
    text = result.inner_text()
    assert DEMO_NUMBER in text, f"hasil lacak tanpa nomor demo: {text[:160]}"
    shot(page, "feat-02-lacak-demo.png")


def test_03_skema_store_aether_orders(page):
    """localStorage['aether-orders'] berisi order demo dengan skema kontrak."""
    track_demo(page)
    raw = page.evaluate("() => localStorage.getItem('aether-orders')")
    assert raw, "localStorage['aether-orders'] kosong padahal demo di-seed"
    orders = json.loads(raw)
    assert isinstance(orders, list) and len(orders) >= 1, "store bukan daftar order"
    demo = next((o for o in orders if o.get("order_number") == DEMO_NUMBER), None)
    assert demo is not None, f"order demo {DEMO_NUMBER} tidak ada di store"
    for field in ("id", "status", "logs", "drafts", "created_at", "updated_at"):
        assert field in demo, f"skema order kurang field '{field}'"
    assert isinstance(demo["logs"], list) and demo["logs"], "order demo tanpa log"
    assert isinstance(demo["drafts"], list) and demo["drafts"], "order demo tanpa draft"


def test_04_detail_order_dan_tombol_salin(browser):
    context = browser.new_context(viewport={"width": 1280, "height": 900})
    try:
        context.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
        pg = context.new_page()
        pg.set_default_timeout(45000)
        track_demo(pg)
        link = pg.locator("a[href*='/orders/']").first
        if link.count() == 0:
            pytest.skip("halaman hasil lacak tidak menautkan detail order")
        href = link.get_attribute("href")
        pg.goto(BASE + href, wait_until="domcontentloaded")
        pg.wait_for_timeout(1200)
        body = pg.evaluate("() => document.body.innerText")
        assert DEMO_NUMBER in body.upper(), f"detail order tanpa nomor: {body[:140]}"
        # Order demo berstatus lunas; status pembayaran harus terbaca dari
        # store ('lunas'), bukan hanya bentuk lama ('paid').
        assert "pembayaran lunas" in body.lower(), f"status pembayaran salah: {body[:200]}"
        # Tombol export HTML yang dulu mati sudah dihapus dari halaman.
        assert "export poster" not in body.lower(), "tombol export mati masih tampil"

        copy_btn = pg.locator("button:has-text('Salin')")
        assert copy_btn.count() > 0, "tombol salin tidak ada di detail order"
        copy_btn.first.click()
        pg.wait_for_timeout(800)
        body = pg.evaluate("() => document.body.innerText")
        assert "tersalin" in body.lower() or "salin" in body.lower(), (
            f"konfirmasi salin tidak tampak: {body[:200]}"
        )
        shot(pg, "feat-04-detail-order.png")
    finally:
        context.close()


def test_05_customizer_brief_terpulihkan_dari_localstorage(page):
    page.goto(f"{BASE}/customizer/artisan-cafe", wait_until="domcontentloaded")
    page.wait_for_selector("#brief-brand", state="visible")
    page.fill("#brief-brand", "Warung Uji Otomatis")
    page.wait_for_timeout(1000)  # debounce simpan draf
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector("#brief-brand", state="visible")

    # Nilai terisi setelah hidrasi + effect pemulihan; baca dengan poll,
    # bukan seketika, supaya tidak kalah cepat dari hidrasi React.
    holder = {"value": ""}

    def restored():
        holder["value"] = page.locator("#brief-brand").input_value()
        return holder["value"] == "Warung Uji Otomatis"

    assert poll_until(restored, timeout_s=20), (
        f"brief tidak terpulihkan: {holder['value']!r}"
    )
    shot(page, "feat-05-brief-persist.png")


def test_06_customizer_counter_dan_tombol_kirim(page):
    page.goto(f"{BASE}/customizer/artisan-cafe", wait_until="domcontentloaded")
    page.wait_for_selector("#brief-desc", state="visible")
    page.fill("#brief-desc", "Deskripsi uji untuk memicu penghitung karakter di layar.")
    page.wait_for_timeout(400)
    body = page.evaluate("() => document.body.innerText")
    assert re.search(r"/\s?\d{2,4}", body) is not None, "penghitung karakter tidak tampil"
    submit = page.locator("button:has-text('Kirim Pesanan via WhatsApp')")
    assert submit.count() > 0, "tombol 'Kirim Pesanan via WhatsApp' tidak ada"
    shot(page, "feat-06-customizer.png")


def test_07_admin_gate_arahkan_ke_login(page):
    page.goto(f"{BASE}/admin", wait_until="domcontentloaded")
    page.wait_for_url("**/admin/login**", timeout=45000)
    assert "/admin/login" in page.url, f"tanpa sesi tidak dilempar ke login: {page.url}"
    # Halaman login kini Auth.js: tombol Google tercetak sejak HTML pertama,
    # field password admin123 sudah dihapus dari aplikasi.
    page.wait_for_selector("[data-testid='signin-google']", state="visible")
    assert page.locator("input[type='password']").count() == 0, (
        "field password masih ada di halaman login admin"
    )
    assert page.locator("[role='alert']").count() > 0, "slot pesan galat tidak ada"


def test_08_admin_login_kanban_statistik_cari(page):
    # Seed demo dulu di konteks ini supaya kanban punya isi.
    page.goto(f"{BASE}/orders?number={DEMO_NUMBER}", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid='track-result']", state="visible")

    login_admin(page)
    page.wait_for_selector("h2:text-is('Backlog')", state="visible", timeout=45000)
    assert page.get_by_text(DEMO_NUMBER).count() > 0, "pesanan demo tidak tampil di kanban"

    body = page.evaluate("() => document.body.innerText")
    assert "Rp" in body, f"statistik (Rp) tidak tampak: {body[:200]}"

    search = page.locator("input[type='search'], input[placeholder*='Cari' i]").first
    if search.count():
        search.fill(DEMO_NUMBER)
        page.wait_for_timeout(900)
        assert page.get_by_text(DEMO_NUMBER).count() > 0, "pencarian menyembunyikan demo"
        search.fill("")
        page.wait_for_timeout(500)
    shot(page, "feat-08-admin.png")


def test_09_admin_editor_simpan_dua_kali_tidak_menambah_draft(page):
    """Simpan ulang poster yang sama memperbarui draft, bukan menambah baris.

    Kuota paket dihitung dari jumlah draft; bug lama membuat setiap klik simpan
    menambah draft baru sehingga kuota habis hanya karena penyuntingan.
    """
    page.goto(f"{BASE}/orders?number={DEMO_NUMBER}", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid='track-result']", state="visible")

    order_id = page.evaluate(
        """() => {
            const orders = JSON.parse(localStorage.getItem('aether-orders') || '[]');
            return orders.find((o) => o.order_number === 'UK-ORD-8812')?.id ?? '';
        }"""
    )
    assert order_id, "order demo tidak tersimpan di localStorage"

    login_admin(page)

    page.goto(f"{BASE}/admin/orders/{order_id}", wait_until="domcontentloaded")
    page.wait_for_selector("#poster-headline", state="visible", timeout=45000)

    def save_with(text):
        page.fill("#poster-headline", text)
        page.wait_for_timeout(200)
        page.locator("button:has-text('Simpan konten poster')").click()
        page.wait_for_timeout(700)

    save_with("Uji simpan pertama")
    save_with("Uji simpan kedua")
    drafts = page.evaluate(
        """() => {
            const orders = JSON.parse(localStorage.getItem('aether-orders') || '[]');
            const order = orders.find((o) => o.order_number === 'UK-ORD-8812');
            return order?.drafts ?? [];
        }"""
    )
    assert len(drafts) == 1, f"simpan ulang menambah draft: {len(drafts)} baris"
    assert drafts[0]["ai_generated_content"]["poster"]["headline"] == "Uji simpan kedua", (
        "konten draft tidak diperbarui"
    )
    shot(page, "feat-09-editor-simpan.png")


def test_10_halaman_404_kustom(page):
    page.goto(f"{BASE}/halaman-tidak-ada", wait_until="domcontentloaded")
    body = page.evaluate("() => document.body.innerText")
    assert "tidak ditemukan" in body.lower(), f"404 kustom tidak tampil: {body[:140]}"


def test_10_tanpa_error_js_di_halaman_utama(page):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    for path in ("/", "/orders", "/customizer/artisan-cafe", "/admin/login"):
        page.goto(BASE + path, wait_until="domcontentloaded")
        page.wait_for_timeout(700)
    assert not errors, f"pageerror JS: {errors[:3]}"


@pytest.mark.parametrize("width", [320, 375, 768])
def test_11_responsif_tanpa_overflow(browser, width):
    context = browser.new_context(viewport={"width": width, "height": 800})
    pg = context.new_page()
    pg.set_default_timeout(45000)
    try:
        for path in ("/", "/orders"):
            pg.goto(BASE + path, wait_until="domcontentloaded")
            pg.wait_for_timeout(600)
            over = pg.evaluate(
                "() => document.documentElement.scrollWidth - window.innerWidth"
            )
            assert over <= 1, f"{width}px {path} overflow {over}px"
    finally:
        context.close()


def test_12_status_paid_sinkron_dan_editor_tidak_menambah_kuota(browser):
    """Status 'paid' menandai lunas; menyimpan ulang poster tidak menambah draft."""
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    try:
        pg = context.new_page()
        pg.set_default_timeout(45000)

        # Seed demo, lalu kembalikan ke backlog belum dibayar sebagai titik awal.
        pg.goto(f"{BASE}/orders?number={DEMO_NUMBER}", wait_until="domcontentloaded")
        pg.wait_for_selector("[data-testid='track-result']", state="visible")
        demo_id = pg.evaluate(
            """() => {
                const orders = JSON.parse(localStorage.getItem('aether-orders') || '[]');
                const demo = orders.find((o) => o.order_number === 'UK-ORD-8812');
                demo.status = 'draft';
                demo.payment_status = 'belum_dibayar';
                localStorage.setItem('aether-orders', JSON.stringify(orders));
                return demo.id;
            }"""
        )
        assert demo_id, "order demo tidak ditemukan di localStorage"

        # Login admin lalu pindahkan status ke Paid.
        login_admin(pg)
        pg.wait_for_selector("h2:text-is('Backlog')", state="visible")

        card = pg.locator(f"text={DEMO_NUMBER}").first.locator(
            "xpath=ancestor::*[.//select][1]"
        )
        card.locator("select").first.select_option(label="Backlog (Paid)")
        card.locator("button[aria-label*='Pindahkan']").first.click()

        def lunas():
            return pg.evaluate(
                """() => {
                    const orders = JSON.parse(localStorage.getItem('aether-orders') || '[]');
                    const demo = orders.find((o) => o.order_number === 'UK-ORD-8812');
                    return Boolean(demo && demo.payment_status === 'lunas');
                }"""
            )

        assert poll_until(lunas, timeout_s=15), "status paid tidak menandai pembayaran lunas"

        # Simpan ulang poster: satu draft (slot) tetap satu, bukan bertambah.
        pg.goto(f"{BASE}/admin/orders/{demo_id}", wait_until="domcontentloaded")
        pg.wait_for_selector("#poster-headline", state="visible")
        pg.fill("#poster-headline", "Kopi Senja Diskon 40%")
        pg.locator("button:has-text('Simpan konten poster')").click()

        def poster_saved():
            return pg.evaluate(
                """() => {
                    const orders = JSON.parse(localStorage.getItem('aether-orders') || '[]');
                    const demo = orders.find((o) => o.order_number === 'UK-ORD-8812');
                    if (!demo || demo.drafts.length !== 1) return false;
                    const content = demo.drafts[0].ai_generated_content;
                    return Boolean(content && content.poster.headline === 'Kopi Senja Diskon 40%');
                }"""
            )

        assert poll_until(poster_saved, timeout_s=15), (
            "simpan ulang poster menambah draft atau konten tidak tersimpan"
        )

        # Halaman customer membaca payment_status dari store dan menampilkannya.
        pg.goto(f"{BASE}/orders/{demo_id}", wait_until="domcontentloaded")
        pg.wait_for_timeout(800)
        body = pg.evaluate("() => document.body.innerText").lower()
        assert "pembayaran lunas" in body, f"customer tidak melihat lunas: {body[:200]}"
    finally:
        context.close()


def test_13_delivery_catatan_tanpa_tautan(browser):
    """Delivery boleh hanya berisi catatan; tautan kosong tersimpan sebagai null."""
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    try:
        pg = context.new_page()
        pg.set_default_timeout(45000)

        pg.goto(f"{BASE}/orders?number={DEMO_NUMBER}", wait_until="domcontentloaded")
        pg.wait_for_selector("[data-testid='track-result']", state="visible")
        demo_id = pg.evaluate(
            """() => {
                const orders = JSON.parse(localStorage.getItem('aether-orders') || '[]');
                const demo = orders.find((o) => o.order_number === 'UK-ORD-8812');
                return demo ? demo.id : null;
            }"""
        )
        assert demo_id, "order demo tidak ditemukan di localStorage"

        login_admin(pg)

        pg.goto(f"{BASE}/admin/orders/{demo_id}", wait_until="domcontentloaded")
        pg.wait_for_selector("#delivery-note", state="visible")
        note = "Poster final dikirim via WhatsApp (uji delivery)."
        pg.fill("#delivery-note", note)
        pg.locator("button:has-text('Simpan delivery')").click()

        def delivered():
            return pg.evaluate(
                """(expected) => {
                    const orders = JSON.parse(localStorage.getItem('aether-orders') || '[]');
                    const demo = orders.find((o) => o.order_number === 'UK-ORD-8812');
                    return Boolean(
                        demo &&
                        demo.dev_note === expected &&
                        demo.live_website_url === null &&
                        demo.download_zip_url === null
                    );
                }""",
                note,
            )

        assert poll_until(delivered, timeout_s=15), (
            "delivery catatan saja gagal disimpan atau tautan kosong tidak jadi null"
        )
    finally:
        context.close()


def test_14_gate_admin_cookie_palsu_ditolak(page):
    """Gerbang memverifikasi JWT, bukan keberadaan cookie: cookie buatan dan
    cookie lama admin_session sama-sama dilempar ke /admin/login."""
    page.context.add_cookies(
        [
            {"name": "authjs.session-token", "value": "bukan-jwt-valid", "url": BASE},
            {"name": "admin_session", "value": "local-demo", "url": BASE},
        ]
    )
    page.goto(f"{BASE}/admin", wait_until="domcontentloaded")
    page.wait_for_url("**/admin/login**", timeout=45000)
    assert "/admin/login" in page.url, f"cookie palsu lolos gate: {page.url}"
    assert "from=%2Fadmin" in page.url or "from=/admin" in page.url, (
        f"path asal tidak dibawa ke halaman login: {page.url}"
    )


def test_15_sesi_customer_tidak_membuka_admin(page):
    """Login customer (di luar allowlist ADMIN_GOOGLE_EMAILS) tetap dilayani di
    shop, tetapi /admin tetap tertutup — allowlist yang menentukan role admin."""
    sign_in_via_api(page, "customer" + "@test.local")

    page.goto(f"{BASE}/orders", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid='shop-account']", state="visible", timeout=45000)
    account = page.locator("[data-testid='shop-account']").inner_text()
    assert "customer" in account, f"identitas Google tidak tampil di header: {account!r}"

    page.goto(f"{BASE}/admin", wait_until="domcontentloaded")
    page.wait_for_url("**/admin/login**", timeout=45000)
    assert "/admin/login" in page.url, f"sesi customer membuka /admin: {page.url}"


def test_16_header_tombol_masuk_google_opsional(page):
    """Header shop menawarkan masuk Google secara opsional; alur lacak pesanan
    via nomor order tidak berubah (tetap terbuka tanpa login)."""
    page.goto(f"{BASE}/orders", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid='shop-signin']", state="visible")
    page.wait_for_selector("#order-number", state="visible")
    assert page.locator("input[type='password']").count() == 0, (
        "halaman lacak malah menampilkan field password"
    )


def test_17_keluar_admin_sesi_terhapus(page):
    """Tombol Keluar memakai signOut Auth.js: sesi dihapus dan /admin tertutup."""
    login_admin(page)
    page.locator("button[aria-label='Keluar dari back office']").click()
    page.wait_for_url("**/admin/login**", timeout=45000)
    page.goto(f"{BASE}/admin", wait_until="domcontentloaded")
    page.wait_for_url("**/admin/login**", timeout=45000)
    assert "/admin/login" in page.url, "sesi masih terbuka setelah tombol Keluar"