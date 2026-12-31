// Lista osób wklejona z arkusza, z eksportu i z notatek
import test from 'node:test'
import assert from 'node:assert/strict'
import { readClients } from '../src/pasteClients.js'

const short = (t) => readClients(t).map((x) => [x.name, x.email, x.phone, x.goal, x.tag].map((y) => y || '-').join('|'))
test('arkusz z nagłówkami', () => assert.deepEqual(short('Imię\tNazwisko\tE-mail\tTelefon\tCel\tGrupa\nOla\tNowak\tOla@Test.PL\t600 700 800\tredukcja\tOnline\nJan\tLis\t\t\t\t'), ['Ola Nowak|ola@test.pl|600 700 800|redukcja|Online', 'Jan Lis|-|-|-|-']))
test('eksport z przecinkami i cudzysłowami', () => assert.deepEqual(short('First Name,Last Name,Email,Phone Number,Goal\nOla,Nowak,ola@test.pl,+48 600-700-800,"5 kg mniej, więcej siły"'), ['Ola Nowak|ola@test.pl|+48 600-700-800|5 kg mniej, więcej siły|-']))
test('notatki bez nagłówków', () => assert.deepEqual(short('1. Ola Nowak - ola@test.pl, 600700800\n• JAN LIS 601 602 603\nEwa; Maj; ewa.maj@test.pl\nPiotr Żak <piotr@test.pl>\nadam.wit@test.pl\n\nola nowak ola@test.pl\nAnna Maria Kowalska-Wrona'), ['Ola Nowak|ola@test.pl|600700800|-|-', 'Jan Lis|-|601 602 603|-|-', 'Ewa Maj|ewa.maj@test.pl|-|-|-', 'Piotr Żak|piotr@test.pl|-|-|-', 'Adam Wit|adam.wit@test.pl|-|-|-', 'Anna Maria Kowalska-Wrona|-|-|-|-']))
test('śmieci i ograniczenia', () => { assert.deepEqual(readClients('\n , ; \n123\n---'), []); assert.equal(readClients(Array.from({ length: 300 }, (_, i) => `Osoba ${String.fromCharCode(97 + i % 26)}${String.fromCharCode(97 + i / 26 | 0)}`).join('\n')).length, 100) })
