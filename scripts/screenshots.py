"""Screenshot the live sites into Pictures/Work. A failed site keeps its old images."""
import io, sys
from PIL import Image
from playwright.sync_api import sync_playwright

ME = "https://portfolio-nine-zeta-0dmm3xfld8.vercel.app/"
SITES = {
    "auyouth": "https://au-youth.onrender.com/",
    "mj": "https://mjlogisticsenterprise.com/",
    "tomy": ME + "Tomy/tomy-fashion.html",
    "lifehub": "https://lifehub-g8z9.onrender.com/",
    "amrogn": ME + "pages/amrogn/amrogn.html",
    "istore": ME + "IStore/istore.html",
    "amharic": "https://amharic-api-10v0.onrender.com/dashboard",
    # habesha is left out: its picture needs ingredients typed in first
}
failed = []
with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, url in SITES.items():
        for kind, w, h, scale in (("desktop", 1440, 900, 1), ("phone", 390, 683 if name == "mj" else 844, 2)):
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale,
                                      is_mobile=kind == "phone", has_touch=kind == "phone")
            page = ctx.new_page()
            try:
                page.goto(url, timeout=120000)
                page.wait_for_timeout(45000 if "onrender" in url else 3000)  # free hosts wake slowly
                res = page.reload(timeout=120000)
                page.wait_for_timeout(8000)
                if not res or res.status >= 400 or "APPLICATION LOADING" in page.inner_text("body").upper():
                    raise RuntimeError("site not ready")
                Image.open(io.BytesIO(page.screenshot())).convert("RGB").save(
                    f"Pictures/Work/{name}-{kind}.webp", quality=82)
                print("ok", name, kind)
            except Exception as e:
                failed.append(f"{name}-{kind}")
                print("kept old", name, kind, e)
            ctx.close()
    browser.close()
print("failed:", failed)
sys.exit(1 if len(failed) == len(SITES) * 2 else 0)
