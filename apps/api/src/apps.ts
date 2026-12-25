import { SITES } from './visits'

// What the admin dashboard knows about each app: how to find its cost, its Lambdas and its users.
export interface AppInfo {
  id: string
  name: string
  /** Cost Explorer tag that marks the app's resources. */
  costTag: { key: 'Project' | 'aws:cloudformation:stack-name'; value: string }
  /** Prefix of the app's Lambda function names. */
  lambdaPrefix: string
  /** Group in the shared pool that grants access; core has none. */
  userGroup?: string
  /** The app's own pool until it moves to the shared one. */
  legacyPoolId?: string
  /** CloudFormation stack the app ran in before Terraform; its past cost still counts for the app. */
  legacyStack?: string
  /** The first real action that counts as "started using": a row under USER#<sub> in the app's table. */
  started?: { table: string; pk: string; sk: string; prefix: string; contains?: string }
}

const rows = (table: string, prefix: string) => ({ table, pk: 'pk', sk: 'sk', prefix })

export const APP_INFO: AppInfo[] = [
  { id: 'core', name: 'Only Tools core', costTag: { key: 'Project', value: 'onlytools' }, lambdaPrefix: 'onlytools-' },
  { id: 'carlog', name: 'CarLog', costTag: { key: 'Project', value: 'carlog' }, lambdaPrefix: 'carlog-', userGroup: 'carlog-user', legacyStack: 'CarLogStack',
    started: { table: 'carlog', pk: 'PK', sk: 'SK', prefix: 'CAR#', contains: '#EVENT#' } },
  { id: 'foodlog', name: 'FoodLog', costTag: { key: 'Project', value: 'foodlog' }, lambdaPrefix: 'foodlog-', userGroup: 'foodlog-user', started: rows('foodlog', 'DAY#') },
  { id: 'moneylog', name: 'MoneyLog', costTag: { key: 'Project', value: 'moneylog' }, lambdaPrefix: 'moneylog-', userGroup: 'moneylog-user', started: rows('moneylog', 'TX#') },
]

/** Which app a Cost Explorer group belongs to. Keys look like "Project$moneylog" and "aws:cloudformation:stack-name$CarLogStack". */
export function appForCostKeys(projectKey: string, stackKey: string): string {
  const project = projectKey.split('$')[1] ?? ''
  const stack = stackKey.split('$')[1] ?? ''
  const hit = APP_INFO.find((a) =>
    (a.costTag.key === 'Project' && a.costTag.value === project) ||
    (a.costTag.key === 'aws:cloudformation:stack-name' && a.costTag.value === stack) ||
    (a.legacyStack !== undefined && a.legacyStack === stack))
  return hit?.id ?? SITES.find((x) => x.id === project)?.id ?? 'other'
}
