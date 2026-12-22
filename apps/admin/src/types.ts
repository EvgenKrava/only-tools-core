export interface User {
  username: string
  sub: string
  email: string
  name?: string
  enabled: boolean
  status: string
  providers: string[]
  createdAt?: string
  groups: string[]
}
export const APPS = [
  { id: 'carlog', name: 'CarLog', accent: 'car', url: 'https://carlog.onlytools.click' },
  { id: 'gighunter', name: 'GigHunter', accent: 'gig', url: 'https://gighunter.onlytools.click' },
  { id: 'foodlog', name: 'FoodLog', accent: 'food', url: 'https://foodlog.onlytools.click' },
  { id: 'moneylog', name: 'MoneyLog', accent: 'money', url: 'https://money.onlytools.click' },
  { id: 'assistant', name: 'Assistant', accent: 'assistant', url: 'https://assistant.onlytools.click' },
] as const

export const accentOf = (id: string): string => APPS.find((a) => a.id === id)?.accent ?? 'hub'
