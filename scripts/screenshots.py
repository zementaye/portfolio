"""Screenshot the live sites into Pictures/Work.

A site that fails keeps its old picture, is listed on the run's summary page,
and turns the run red so it gets noticed. The good pictures are still saved.
"""
import io, os, sys, time
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright

ME = os.environ.get("PORTFOLIO_URL", "https://portfolio-nine-zeta-0dmm3xfld8.vercel.app/")
SITES = {
    "auyouth": "https://auyouthvercel.vercel.app/",
    "mj": "https://mjlogisticsenterprise.com/",
    "tomy": ME + "Tomy/tomy-fashion.html",
    "lifehub": "https://lifehub-drab.vercel.app/",
    "amrogn": ME + "pages/amrogn/amrogn.html",
    "istore": ME + "IStore/istore.html",
    "habesha": "https://habesha-recipe-finder-psi.vercel.app/",
    "amharic": "https://amharic-api-10v0.onrender.com/dashboard",
}
WAKE_LIMIT = 240  # seconds to wait for a sleeping free host
SETTLE = 8000     # ms for intros, fonts and pictures


def asleep(page):
    return "application loading" in page.title().lower()


def open_awake(page, url):
    """Open the page, reloading until the host has finished waking up."""
    end = time.time() + WAKE_LIMIT
    while True:
        problem = "still waking up"
        try:
            res = page.goto(url, timeout=90000, wait_until="load")
            if res and res.status < 400 and not asleep(page):
                return
            if res and res.status >= 400:
                problem = f"HTTP {res.status}"
        except Exception as e:
            problem = str(e).splitlines()[0]
        if time.time() > end:
            raise RuntimeError(problem)
        page.wait_for_timeout(10000)


def close_cookie_notice(page):
    """These sites only say they use necessary cookies; close the notice so it is not in the picture."""
    for name in ("Accept", "OK"):
        button = page.get_by_role("button", name=name, exact=True)
        if button.count() and button.first.is_visible():
            button.first.click()
            page.wait_for_timeout(1000)
            return


def add_ingredients(page, kind):
    """The recipe finder is empty until something is in the kitchen. While its API
    is asleep it shows sample data, so wait for the API and try again."""
    for attempt in range(4):
        for item in ("garlic", "berbere", "chicken", "lentils", "ginger"):
            page.get_by_role("button", name=f"+ {item}", exact=True).click()
            page.wait_for_timeout(300)
        found = page.get_by_text("dishes found").first
        found.wait_for(timeout=60000)
        page.wait_for_timeout(2000)
        if not page.get_by_text("API unreachable").count():
            break
        if attempt == 3:
            raise RuntimeError("the recipe API did not wake up")
        page.wait_for_timeout(30000)
        page.reload(wait_until="load")
        page.wait_for_timeout(3000)
    start = page.get_by_role("button", name="By ingredient") if kind == "desktop" else found
    start.evaluate("el => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 24)")
    page.wait_for_timeout(3000)


def main():
    failed, rows = [], []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name, url in SITES.items():
            for kind, w, h, scale in (("desktop", 1440, 900, 1), ("phone", 390, 683 if name == "mj" else 844, 2)):
                ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale,
                                          is_mobile=kind == "phone", has_touch=kind == "phone")
                page = ctx.new_page()
                try:
                    open_awake(page, url)
                    page.wait_for_timeout(SETTLE)
                    close_cookie_notice(page)
                    if name == "habesha":
                        add_ingredients(page, kind)
                    shot = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
                    if max(ImageStat.Stat(shot).stddev) < 6:
                        raise RuntimeError("the page came out blank")
                    shot.save(f"Pictures/Work/{name}-{kind}.webp", quality=82)
                    result = "updated"
                except Exception as e:
                    failed.append(f"{name}-{kind}")
                    result = "kept the old picture: " + str(e).splitlines()[0]
                print(name, kind, result, flush=True)
                rows.append(f"| {name} | {kind} | {result} |")
                ctx.close()
        browser.close()
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("| Site | Size | Result |\n| --- | --- | --- |\n" + "\n".join(rows) + "\n")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
