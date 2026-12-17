import sys, time, base64
from playwright.sync_api import sync_playwright
style, fmt = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 430, 'height': 900}, accept_downloads=True)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto('http://127.0.0.1:3999/app.html?lang=fr'); pg.wait_for_timeout(1200)
    pg.evaluate("document.querySelector('[data-tool=video]').click()")
    pg.wait_for_selector('.vtool', timeout=10000)
    pg.click(f'.vtool [data-style={style}]'); pg.click(f'.vtool [data-fmt="{fmt}"]')
    if len(sys.argv) > 3: pg.fill('.vtool [data-k=lines]', '\n'.join(f'Phrase numéro {i} du manifeste' for i in range(int(sys.argv[3]))))
    pg.fill('.vtool [data-k=brand]', 'Wealthy'); pg.fill('.vtool [data-k=number]', '500 heures de vidéo')
    m = 'tools/bench/video/medias/'
    pg.set_input_files('.vtool [data-f=media]', [m + f for f in ['p1.jpg', 'p2.jpg', 'p3.jpg', 'p4.jpg', 'p5.jpg', 'starter.jpg', 'clip.mp4']])
    pg.set_input_files('.vtool [data-f=logo]', m + 'logo.png')
    pg.set_input_files('.vtool [data-f=music]', m + 'beat120.m4a')
    pg.wait_for_timeout(2500)
    pg.locator('.vtool').screenshot(path=f'/tmp/ui_{style}.png')
    t0 = time.time(); pg.click('.vtool [data-a=make]')
    pg.wait_for_selector('.vtool .vout video, .vtool .vout p:not(:has(b[data-p]))', timeout=300000)
    info = pg.locator('.vtool .vout p').first.inner_text()
    if pg.locator('.vtool .vout [data-dl]').count():
        with pg.expect_download(timeout=30000) as dl: pg.click('.vtool .vout [data-dl]')
        dl.value.save_as(f'/tmp/out_{style}_{fmt.replace(":","x")}.mp4')
    print(style, fmt, '|', info, '| export', round(time.time() - t0, 1), 's |', errs[:3])
    b.close()
