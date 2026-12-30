import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { nf } from './lib.js'
import { Avatar, Icon, MenuBtn } from './ui.jsx'

// Przestrzenne ikony kafelków. Kolory podaje rola (--i1, --i2, --i3), a wspólne przejścia barw rysuje raz <Paints />.
const A = 'url(#ia)', B = 'url(#ib)', K = 'url(#ik)', W = 'url(#iw)'
const R = (x, y, width, height, rx, fill, more) => <rect {...{ x, y, width, height, rx, fill }} {...more} />
const L = (d, stroke = '#fff', w = 2.4) => <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
const ART = {
  lift: <g transform="rotate(-38 24 24)">{R(9, 21, 30, 6, 3, K)}{R(4, 16, 5, 16, 2.5, B)}{R(39, 16, 5, 16, 2.5, B)}{R(8, 11, 7.5, 26, 3.5, A)}{R(32.5, 11, 7.5, 26, 3.5, A)}{R(9.5, 13, 2.2, 14, 1.1, W)}{R(34, 13, 2.2, 14, 1.1, W)}</g>,
  food: <><circle cx="15" cy="18" r="7" fill={B} /><circle cx="25" cy="13" r="7.5" fill={A} /><circle cx="34" cy="18.500" r="6" fill={B} /><path d="M5 22h38c0 11-7 19-16 19h-6C12 41 5 33 5 22z" fill={K} /><path d="M5 22h38c0 1.600-.2 3-.5 4.500h-37C5.200 25 5 23.600 5 22z" fill={A} />{L('M12 32c1.500 2.800 3.600 4.600 6 5.400', '#ffffff66', 2)}</>,
  pill: <><g transform="rotate(-42 22 22)">{R(3, 14.500, 38, 15, 7.500, K)}<path d="M10.500 14.500H22v15H10.500a7.500 7.500 0 010-15z" fill={A} />{R(9, 17, 27, 2.600, 1.300, W)}</g><ellipse cx="36" cy="37" rx="8" ry="6" fill={B} /><ellipse cx="36" cy="35" rx="8" ry="6" fill={A} />{L('M31.500 36.500l9-3', '#ffffff99', 1.800)}</>,
  flame: <><path d="M26 3c1 9 13 13 13 26 0 9-6.500 15-15 15S9 38 9 29.500C9 22 13 19 14.500 13c3 2 4.500 5 4.500 8 4-4.500 6-10 7-18z" fill={A} /><path d="M25 21c.5 5 6 7 6 13.500 0 4.500-3 7.500-7 7.500s-7-3-7-7c0-4 3-5.500 3.500-9 1.800 1 2.500 2.500 2.500 4 1.500-2.500 2-5.500 2-9z" fill={K} /><path d="M14.500 24c-1.500 2.500-2 5-1.500 8" fill="none" stroke="#ffffff88" strokeWidth="2" strokeLinecap="round" /></>,
  report: <>{R(8, 7, 32, 37, 6, B)}{R(11.500, 11, 25, 29, 3.500, '#fff')}{R(16, 3.500, 16, 9, 3.500, K)}{L('M16 20h16M16 26h16M16 32h9', 'var(--i2)', 2.600)}</>,
  chart: <>{R(5, 27, 9.500, 16, 3, B)}{R(19, 19, 9.500, 24, 3, A)}{R(33, 9, 9.500, 34, 3, K)}{R(21, 21, 2.200, 14, 1.100, W)}{R(35, 11, 2.200, 20, 1.100, W)}{L('M5 18L16 9.500l6 3.500L31 4', 'var(--i2)', 2.800)}</>,
  people: <><circle cx="33" cy="15" r="6.500" fill={K} /><path d="M22 40c0-9 4-14.500 11-14.500S45 31 45 40z" fill={K} /><circle cx="18" cy="15" r="8.500" fill={A} /><path d="M3 43c0-11 5.500-17 15-17s15 6 15 17z" fill={A} /><path d="M12.500 13a6 6 0 013.500-4" fill="none" stroke="#ffffff99" strokeWidth="2" strokeLinecap="round" /></>,
  money: <>{[34, 27, 20].map((y, i) => <g key={y}><path d={`M5 ${y}v5c0 3 6 5.500 13.500 5.500S32 ${y + 8} 32 ${y + 5}v-5z`} fill={i % 2 ? K : B} /><ellipse cx="18.500" cy={y} rx="13.500" ry="5.500" fill={i % 2 ? K : A} /></g>)}<circle cx="33" cy="15" r="11.500" fill={B} /><circle cx="32" cy="14" r="11.500" fill={A} /><circle cx="32" cy="14" r="8" fill="none" stroke="#ffffff88" strokeWidth="1.600" />{L('M29.500 10.500h5l-5 7h5', '#fff', 2.200)}</>,
  stack: <><path d="M24 24l20 9.500-20 10-20-10z" fill={K} /><path d="M24 14.500L44 24 24 34 4 24z" fill={B} /><path d="M24 4l20 10-20 10L4 14z" fill={A} />{L('M12 14l12-6', '#ffffff99', 2)}</>,
  note: <><path d="M12 4h17l10 10v26a4 4 0 01-4 4H12a4 4 0 01-4-4V8a4 4 0 014-4z" fill={A} /><path d="M29 4l10 10h-7a3 3 0 01-3-3z" fill={B} />{L('M15 20h15M15 27h12M15 34h7', '#fff', 2.600)}<g transform="rotate(42 36 34)">{R(33, 20, 6.500, 20, 2, K)}<path d="M33 40h6.500l-3.200 6z" fill="#cfd4de" /></g></>,
  quiz: <>{R(6, 6, 32, 36, 7, B)}{R(9, 9, 32, 34, 7, A)}{L('M14.500 19l3 3 5-6M14.500 31.500l3 3 5-6', '#fff', 2.800)}{L('M28 20h7M28 32.500h7', '#ffffffb0', 2.800)}</>,
  cal: <>{R(5, 9, 38, 35, 7, K)}<path d="M12 9h24a7 7 0 017 7v4H5v-4a7 7 0 017-7z" fill={A} />{R(13, 4, 5, 10, 2.500, B)}{R(30, 4, 5, 10, 2.500, B)}{[[12, 25], [21, 25], [30, 25], [12, 33.500], [21, 33.500]].map(([x, y]) => <g key={x + '-' + y}>{R(x, y, 6, 5.500, 1.600, '#ffffff55')}</g>)}{R(30, 33.500, 6, 5.500, 1.600, A)}</>,
  book: <><path d="M24 11C19 6.500 12 5.500 4 6.500V38c8-1 15 0 20 4.500z" fill={A} /><path d="M24 11c5-4.500 12-5.500 20-4.500V38c-8-1-15 0-20 4.500z" fill={K} />{L('M10 15c3.500 0 6 .6 8.500 2M10 22c3.500 0 6 .6 8.500 2', '#fff', 2.200)}</>,
  chat: <><path d="M19 15h18a7 7 0 017 7v10a7 7 0 01-7 7v6l-8-6H19a7 7 0 01-7-7V22a7 7 0 017-7z" fill={K} /><path d="M11 4h18a7 7 0 017 7v10a7 7 0 01-7 7H19l-8 6v-6a7 7 0 01-7-7V11a7 7 0 017-7z" fill={A} /><circle cx="13" cy="16" r="2.200" fill="#fff" /><circle cx="20" cy="16" r="2.200" fill="#fff" /><circle cx="27" cy="16" r="2.200" fill="#fff" /></>,
  cup: <><path d="M13 9H4c0 8 4 12 11 13M35 9h9c0 8-4 12-11 13" fill="none" stroke={B} strokeWidth="4" strokeLinecap="round" /><path d="M11 4h26v14c0 8-5.500 13-13 13S11 26 11 18z" fill={A} />{R(21, 29, 6, 9, 2, B)}{R(12, 36, 24, 8, 3, K)}{R(15, 8, 3, 14, 1.500, W)}</>,
  user: <><circle cx="24" cy="15" r="11" fill={A} /><path d="M4 44c0-10 7.500-16 20-16s20 6 20 16z" fill={K} /><path d="M17 13a7.500 7.500 0 014.500-5.500" fill="none" stroke="#ffffff99" strokeWidth="2.200" strokeLinecap="round" /></>,
}
export const Paints = () => <svg className="paints" width="0" height="0" aria-hidden="true"><defs>
  <linearGradient id="ia" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stopColor="var(--i1)" /><stop offset="1" stopColor="var(--i2)" /></linearGradient>
  <linearGradient id="ib" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stopColor="var(--i2)" /><stop offset="1" stopColor="var(--i3)" /></linearGradient>
  <linearGradient id="ik" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stopColor="#5d6575" /><stop offset=".45" stopColor="#272b35" /><stop offset="1" stopColor="#0c0e12" /></linearGradient>
  <linearGradient id="iw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".75" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs></svg>
export const Art = ({ n, size = 42 }) => <svg className="art" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">{ART[n]}</svg>
// Kafelki: [adres, ikona, podpis, plakietka]
export const Tiles = ({ list, label, className = '', children }) => <nav className={'tiles ' + className} aria-label={label}>{list.map(([to, n, l, badge]) => <Link key={to} to={to}><Art n={n} /><span>{l}</span>{badge > 0 && <b className="count">{badge}<span className="sr"> do sprawdzenia</span></b>}</Link>)}{children}</nav>

export function Ring({ value, size = 52, tone, children }) {
  const v = Math.round(Math.max(0, Math.min(1, value || 0)) * 100)
  return <span className="ring" style={{ width: size, height: size, '--tone': tone }}><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17.500" />{v > 0 && <circle className="on" cx="20" cy="20" r="17.500" pathLength="100" strokeDasharray={`${v} 100`} />}</svg><b className="num">{children ?? `${v}%`}</b></span>
}
// Czarny kwadratowy przycisk u góry strony głównej
export const Key = ({ n, label, count, to, onClick }) => { const inside = <><Icon n={n} size={20} />{count > 0 && <b className="count">{count}</b>}</>, name = count > 0 ? `${label}: ${count}` : label; return to ? <Link className="key" to={to} aria-label={name}>{inside}</Link> : <button type="button" className="key" aria-label={name} onClick={onClick}>{inside}</button> }
export const Top = ({ name, photo, line, children }) => <><div className="topbar">{children}<MenuBtn /></div>
  <header className="hello"><h1>{name},<small>{line}</small></h1><Link to="/konto" aria-label="Konto"><Face name={name} photo={photo} /></Link></header></>
export const Face = ({ big, ...p }) => <Avatar {...p} className={'face' + (big ? ' big' : '')} />

// Czarne karty przewijane na boki; strzałki dla myszy i klawiatury
export function Reel({ label, children }) {
  const box = useRef(), [edge, setEdge] = useState([true, true]), cards = children.flat().filter(Boolean)
  const look = () => { const b = box.current; if (b) setEdge((o) => { const n = [b.scrollLeft < 8, b.scrollLeft > b.scrollWidth - b.clientWidth - 8]; return n[0] === o[0] && n[1] === o[1] ? o : n }) }
  useEffect(() => { look(); const o = new ResizeObserver(look); o.observe(box.current); return () => o.disconnect() }, [cards.length])
  const go = (way) => { const b = box.current; b.scrollBy({ left: way * (b.firstElementChild.offsetWidth + 12), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  return <section className="reel" aria-label={label}><div className="track" ref={box} onScroll={look}>{cards}</div>
    {!edge[0] && <button type="button" className="notch back-one" aria-label="Poprzednia karta" onClick={() => go(-1)}><Icon n="left" size={16} /></button>}{!edge[1] && <button type="button" className="notch" aria-label="Następna karta" onClick={() => go(1)}><Icon n="right" size={16} /></button>}</section>
}
export const Card = ({ title, aside, className = '', children, foot }) => <article className={'card dark ' + className}><header><h2>{title}</h2>{aside}</header><div className="mid">{children}</div>{foot && <footer>{foot}</footer>}</article>
const NUT = [['p', 'B', 'białko'], ['f', 'T', 'tłuszcz'], ['c', 'W', 'węglowodany']]
// Zjedzone dziś makroskładniki na tle całego dnia
export const Nutrients = ({ now, all }) => NUT.map(([k, s, l]) => <span key={k} className="nut" style={{ '--tone': `var(--${k})` }}><Ring value={now[k] / (all[k] || 1)} size={36}>{s}</Ring><small className="num"><span className="sr">{l}: </span>{nf(now[k], 0)}/{nf(all[k], 0)}</small></span>)
