// Minimalny router zgodny z tą częścią Expressa, której używa server/app.js
function Router() {
  const stack = []
  const match = (l, path) => {
    const a = l.path.split('/').filter(Boolean), b = path.split('/').filter(Boolean), params = {}
    if (l.method ? a.length !== b.length : a.length > b.length) return null
    for (let i = 0; i < a.length; i++) if (a[i][0] === ':') params[a[i].slice(1)] = decodeURIComponent(b[i]); else if (a[i] !== b[i]) return null
    return { params, rest: '/' + b.slice(a.length).join('/') }
  }
  const router = async (req, res, done) => {
    const path = req.path; let err
    for (const l of stack) {
      if (res.headersSent) return
      const m = (!l.method || l.method === req.method) && match(l, path)
      if (!m) continue
      for (const fn of l.fns) {
        if (!!err !== (fn.length === 4)) continue
        let went = false
        req.params = m.params; req.path = l.method ? path : m.rest
        try { const next = (e) => { went = true; if (e) throw e }; const a = err ? [err, req, res, next] : [req, res, next]; err = undefined; await fn(...a) } catch (e) { err = e }
        req.path = path
        if (res.headersSent) return
        if (!went && !err) return
      }
    }
    if (err) throw err
    done?.()
  }
  router.use = (...a) => { const path = typeof a[0] === 'string' ? a.shift() : '/'; stack.push({ path, fns: a }) }
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) router[m] = (path, ...fns) => stack.push({ method: m.toUpperCase(), path, fns })
  return Object.assign(router, { set() {}, disable() {} })
}
const express = () => Router()
export default Object.assign(express, { Router, json: () => (req, res, next) => next(), static: () => (req, res, next) => next() })
