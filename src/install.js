// Instalacja na telefonie: Android sam podsuwa okno instalacji, na iPhonie trzeba dodać ikonę ręcznie w Safari
export const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
export const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
let offer = null
const heard = new Set(), tell = () => heard.forEach((f) => f())
// Przeglądarka zgłasza gotowość raz, często zanim pojawi się ekran, dlatego nasłuch działa od startu
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; tell() })
addEventListener('appinstalled', () => { offer = null; tell() })
export const watchInstall = (f) => { heard.add(f); return () => heard.delete(f) }
// prompt: można zainstalować jednym dotknięciem; ios: instrukcja; '': już zainstalowana albo przeglądarka nie potrafi
export const installWay = () => installed() ? '' : offer ? 'prompt' : ios() ? 'ios' : ''
export async function install() {
  const e = offer; offer = null // okno można pokazać tylko raz; po odmowie przeglądarka sama zgłosi się później
  try { await e.prompt(); await e.userChoice } finally { tell() }
}
