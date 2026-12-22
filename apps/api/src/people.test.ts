import { describe, expect, it } from 'vitest'
import { countPeople, parseVisitKey, type Visit } from './people'

const visit = (app: string, firstDay: string, lastDay: string, started = false): Visit =>
  ({ pk: `visit#c#${firstDay}${lastDay}`, app, sub: 's', firstDay, lastDay, started })

describe('countPeople', () => {
  const today = '2027-01-20'
  it('counts who came, started and came back at least 7 days later', () => {
    const { byApp, since } = countPeople([
      visit('carlog', '2027-01-01', '2027-01-08', true),  // back on day 7
      visit('carlog', '2027-01-01', '2027-01-07', true),  // last seen on day 6
      visit('carlog', '2027-01-13', '2027-01-13'),        // exactly a week ago
      visit('carlog', '2027-01-14', '2027-01-20'),        // too early to say
      visit('foodlog', '2026-12-30', '2027-01-20', true), // across the new year
    ], today)
    expect(byApp.carlog).toEqual({ came: 4, started: 2, returned: 1, couldReturn: 3 })
    expect(byApp.foodlog).toEqual({ came: 1, started: 1, returned: 1, couldReturn: 1 })
    expect(since).toBe('2026-12-30')
  })
  it('gives zeros to every app nobody opened, and none to core', () => {
    const { byApp, since } = countPeople([], today)
    expect(Object.keys(byApp).sort()).toEqual(['assistant', 'carlog', 'foodlog', 'gighunter', 'moneylog'])
    expect(byApp.moneylog).toEqual({ came: 0, started: 0, returned: 0, couldReturn: 0 })
    expect(since).toBeNull()
  })
})

describe('parseVisitKey', () => {
  it('maps the client id to its app and ignores other clients', () => {
    expect(parseVisitKey('visit#abc#user-1', { abc: 'carlog' })).toEqual({ app: 'carlog', sub: 'user-1' })
    expect(parseVisitKey('visit#landing#user-1', { abc: 'carlog' })).toBeNull()
  })
})
