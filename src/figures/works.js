// Nazwy partii na rysunku i które z nich pracują; osobno od postaci 3D, bo potrzebne od razu przy opisie
export const ZONES = { quad: 'przód uda', ham: 'tył uda', add: 'przywodziciele', glute: 'pośladki', calf: 'łydki', lat: 'najszersze grzbietu', low: 'prostowniki grzbietu', trap: 'kaptury', chest: 'klatka', delt: 'barki', biceps: 'biceps', triceps: 'triceps', forearm: 'przedramiona', abs: 'brzuch', obl: 'skośne brzucha' }
const GROUPS = { Nogi: ['quad', 'ham', 'add'], Pośladki: ['glute'], Łydki: ['calf'], Plecy: ['lat', 'low', 'trap'], Klatka: ['chest'], Barki: ['delt'], Biceps: ['biceps'], Triceps: ['triceps'], Brzuch: ['abs', 'obl'] }
// [główne, pomocnicze]. Gdy trener przypisał animację do innej partii niż zwykle, liczy się jego wybór.
export function worksOf(move, muscle) {
  const [main = [], more = []] = move.m || [], own = GROUPS[muscle]
  return !own || main.some((z) => own.includes(z)) ? [main, more] : [own.slice(0, 1), []]
}
