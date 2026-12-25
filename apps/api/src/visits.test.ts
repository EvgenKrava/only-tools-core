import { describe, expect, it } from 'vitest'
import { appForCostKeys } from './apps'
import { siteOfOrigin, sumVisits } from './visits'

describe('visits', () => {
  it('knows our sites by origin and nobody else', () => {
    expect(siteOfOrigin('https://rayon.onlytools.click')?.id).toBe('rayon')
    expect(siteOfOrigin('https://onlytools.click')?.id).toBe('onlytools')
    expect(siteOfOrigin('https://evil.example')).toBeUndefined()
    expect(siteOfOrigin('http://onlytools.click')).toBeUndefined()
    expect(siteOfOrigin(undefined)).toBeUndefined()
  })

  it('adds days up into this week, the week before and 30 days', () => {
    const c = (day: string, people: number, opens: number, site = 'taro') => ({ site, day, people, opens })
    const sites = sumVisits([c('2027-01-20', 2, 5), c('2027-01-14', 1, 1), c('2027-01-13', 4, 4), c('2026-12-21', 9, 9), c('2027-01-20', 7, 7, 'rayon')], '2027-01-20')
    expect(sites.find((x) => x.id === 'taro')).toMatchObject({ since: '2026-12-21', people7d: 3, peoplePrev7d: 4, people30d: 7, opens30d: 10 })
    expect(sites.find((x) => x.id === 'onlytools')).toMatchObject({ since: null, people7d: 0 })
  })

  it('gives each site its own cost', () => {
    expect(appForCostKeys('Project$rayon', 'aws:cloudformation:stack-name$')).toBe('rayon')
    expect(appForCostKeys('Project$', 'aws:cloudformation:stack-name$')).toBe('other')
  })
})
