// Arkusz poglądowy, początek i koniec ruchu: node figura/arkusz.cjs PLIK.jpg od do [szer wys kolumny] [regex]
const { chromium } = require('playwright'), fs = require('fs')
const [out, from, to, W = 230, H = 250, cols = 8, rx = ''] = process.argv.slice(2)
;(async () => { const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('console', (m) => !/GL Driver|vite/.test(m.text()) && console.log(m.text())); p.on('pageerror', (e) => console.log('BŁĄD', e.message))
  await p.goto('http://localhost:5199/src/figures/bones.js')
  const url = await p.evaluate(async ([from, to, W, H, cols, rx]) => {
    const g = await import('/src/figures/gl.js'), P = { ...await import('/src/figures/pose.js'), ...await import('/src/figures/works.js') }, { MOVES } = await import('/src/figures/moves.js'), e = await g.start()
    const names = Object.keys(MOVES).filter((n) => new RegExp(rx).test(n)).slice(from, to), n = names.length * 2, c = document.createElement('canvas'); c.width = W * Math.min(cols, n); c.height = H * Math.ceil(n / cols); const x = c.getContext('2d'); x.font = '12px sans-serif'; x.fillStyle = '#fff'
    names.forEach((name, i) => { try { const m = MOVES[name], [main, more] = P.worksOf(m), glow = new Float32Array(16), S = P.jointsAt(m, 0), cam = g.camera(P.bounds(m), ...P.viewOf(m), W / H); g.ZONE_ORDER.forEach((z, k) => { glow[k + 1] = main.includes(z) ? 1 : more.includes(z) ? 0.42 : 0 })
      for (const k of [0, 1]) { const u = m.loop ? k * 0.25 : k * 0.5, s = P.jointsAt(m, u), X = ((i * 2 + k) % cols) * W, Y = Math.floor((i * 2 + k) / cols) * H; x.drawImage(e.render(W, H, { M: s.M, prims: P.gearAt(m, s, S, u), cam, glow, one: m.one }), X, Y); if (!k) x.fillText(name, X + 4, Y + 12) } } catch (err) { console.log(name, err.message) } })
    return c.toDataURL('image/jpeg', 0.9) }, [+from, +to, +W, +H, +cols, rx])
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); await b.close() })()
