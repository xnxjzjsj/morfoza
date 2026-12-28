const { chromium, devices } = require('playwright'); const S = process.env.OUT, U = process.env.URL_APP
;(async () => {
  const b = await chromium.launch(), errs = [], step = async (n, f) => { try { await f(); console.log('ok  ', n) } catch (e) { console.log('FAIL', n, e.message.split('\n').slice(0, 4).join(' ')) } }
  const login = async (o, m) => { const c = await b.newContext({ locale: 'pl-PL', acceptDownloads: true, ...o }), p = await c.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (x) => x.type() === 'error' && !/401/.test(x.text()) && errs.push(x.text())); await p.goto(U); await p.fill('[name=email]', m); await p.fill('[name=password]', 'demo1234'); await p.click('form .primary'); await p.waitForSelector('text=Cześć'); return p }
  const [t, k] = await Promise.all([login({ viewport: { width: 1280, height: 900 } }, 'trener@demo.pl'), login({ ...devices['iPhone 13'], defaultBrowserType: undefined }, 'klient@demo.pl')])
  await step('gotowy plan trafia do szablonów', async () => { await t.goto(U + '/plany'); await t.click('text=Gotowe plany'); await t.click('[aria-label="Dodaj: Góra / dół 4× w tygodniu"]'); await t.locator('dialog li', { hasText: 'Góra / dół' }).locator('text=dodany').waitFor(); await t.waitForTimeout(200); await t.screenshot({ path: S + 'gotowe.png' }); await t.keyboard.press('Escape'); await t.click('main >> text=Góra / dół 4× w tygodniu'); await t.waitForSelector('text=Serie na partię'); if (await t.locator('.eitem').count() !== 22) throw Error('ćwiczeń: ' + await t.locator('.eitem').count()) })
  await step('kalkulator ustawia cel diety', async () => {
    const id = await t.evaluate(async () => { const c = (await (await fetch('/api/clients')).json()).find((x) => /Anna/.test(x.name)); return (await (await fetch('/api/clients/' + c.id)).json()).diets[0].id })
    await t.goto(U + '/diety/' + id); await t.click('text=Policz zapotrzebowanie'); await t.waitForFunction(() => document.querySelector('dialog [name=kg]').value === '69.1'); await t.fill('[name=age]', '30'); await t.fill('[name=cm]', '168'); await t.selectOption('[name=active]', '1.55'); await t.waitForTimeout(200); await t.screenshot({ path: S + 'kalkulator.png' }); await t.click('text=Ustaw jako cel')
    const got = await t.locator('.grid4 input').evaluateAll((l) => l.map((x) => Number(x.value))); if (got[0] !== 1750 || got[1] !== 140) throw Error(got.join(' ')); await t.click('text="Zapisz"'); await t.waitForSelector('text=Zapisano')
  })
  await step('szablon dla wielu osób', async () => { await t.goto(U + '/plany'); await t.click('[aria-label^="Przypisz:"]'); await t.click('text=Zaznacz wszystkich'); await t.screenshot({ path: S + 'wiele.png' }); await t.click('dialog >> text=/Przypisz \\(5\\)/'); await t.waitForSelector('dialog', { state: 'detached' }); await t.goto(U + '/podopieczni'); await t.waitForSelector('.col.wk'); await t.waitForTimeout(200); await t.screenshot({ path: S + 'lista.png' }) })
  await step('spotkanie do kalendarza', async () => { const [d] = await Promise.all([k.waitForEvent('download'), k.locator('text=Dodaj do kalendarza').first().click()]); if (d.suggestedFilename() !== 'spotkanie.ics') throw Error(d.suggestedFilename()); await k.locator('.cal').first().scrollIntoViewIfNeeded(); await k.screenshot({ path: S + 'spotkanie.png' }) })
  await step('wydruk planu i diety', async () => {
    for (const [p, path, file, must] of [[k, '/dieta', 'druk-dieta.pdf', 'Śniadanie'], [k, '/trening', 'druk-plan.pdf', 'Trening A']]) {
      await p.addInitScript(() => { window.print = () => { window.printed = true } }); await p.goto(U + path); await p.click('text=Drukuj lub PDF'); await p.waitForFunction(() => window.printed)
      await p.emulateMedia({ media: 'print' }); if (!await p.locator('.print >> text=' + must).first().isVisible() || await p.locator('.cnav').isVisible()) throw Error(path); await p.pdf({ path: S + file, format: 'A4' }); await p.screenshot({ path: S + file.replace('pdf', 'png') }); await p.emulateMedia({ media: null })
      if (await p.locator('.print').isVisible()) throw Error('widać na ekranie')
    }
  })
  console.log('błędy konsoli', errs); await b.close()
})()
