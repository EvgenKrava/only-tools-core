import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

// Same language choice as the landing and every Only Tools app: the `ot_lang` cookie on
// .onlytools.click, else the browser language, else English.
export type Lang = 'en' | 'uk' | 'ru'
export const LANGS: { code: Lang; label: string; name: string }[] = [
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'uk', label: 'UA', name: 'Українська' },
  { code: 'ru', label: 'RU', name: 'Русский' },
]
const pick = (v: string | null | undefined): Lang | null => {
  const c = String(v ?? '').toLowerCase().slice(0, 2)
  return c === 'en' || c === 'uk' || c === 'ru' ? c : null
}
function initialLang(): Lang {
  const m = document.cookie.match(/(?:^|;\s*)ot_lang=([^;]+)/)
  return pick(m?.[1]) ?? (navigator.languages ?? [navigator.language]).map(pick).find((x): x is Lang => !!x) ?? 'en'
}
function saveLang(code: Lang) {
  const domain = location.hostname.endsWith('onlytools.click') ? '; domain=onlytools.click' : ''
  document.cookie = `ot_lang=${code}; path=/; max-age=31536000; samesite=lax${domain}`
}

const en = {
  loading: 'Loading…', noAccess: 'No access', noAccessText: 'The admin panel is for Only Tools administrators.',
  backHome: 'Back to Only Tools', overview: 'Overview', users: 'Users', errors: 'Errors',
  language: 'Language',
  more: 'More', costs: 'Costs', openApp: 'Open the app', openSite: 'Only Tools website', signOut: 'Sign out', signedInAs: 'Signed in as {email}',
  loadAndCost: 'Load and cost', noAppData: 'No data about this app yet.', allApps: 'All', ofLatest: '{n} among the latest {max}',
  // Overview
  refresh: 'Refresh', refreshing: 'Refreshing…', updated: 'Updated {when} · refreshes daily',
  awsMonth: 'AWS this month', ofBudget: 'of {budget} budget', forecast: 'Forecast {v}', lastMonth: 'Last month {v}',
  dailyCost: 'Daily cost, this month', dailyCostAria: 'Daily AWS cost this month', costLag: 'AWS cost data lags by up to a day.',
  accounts: 'Only Tools accounts', accountsUnit: 'app accesses in the shared account',
  apps: 'Apps', errors7d: '{n} errors / 7d', noErrors: 'No errors', usersUnit: 'users', ownSignIn: 'in its own sign-in',
  requests7d: 'requests / 7d', thisMonth: 'this month', requestsAria: '{app} requests per day, last 30 days',
  requestsDaily: 'Requests per day, last 30 days', shared: 'Shared and untagged',
  sharedUnit: 'this month (DNS, tax, untagged resources)',
  people: 'People', peopleMissing: 'No data yet. It appears after the next daily update.',
  peopleSince: 'Counted since {date}.', peopleNone: 'Nobody has been counted yet.',
  peopleHint: 'Without Only Tools admins. "Came back" means opened the app again 7 or more days after the first visit, out of those who first came at least a week ago. A dash means it is too early to say.',
  came: 'came', started: 'started', returned: 'came back', ofN: '{v} of {n}',
  startedCarlog: 'Started: added a service record.', startedFoodlog: 'Started: logged food in the diary.',
  startedMoneylog: 'Started: has at least one transaction.',
  sites: 'Sites', siteWeek: '7 days (before: {n})', siteMonth: '30 days', siteCost: 'AWS this month',
  sitesHint: 'Visitors: each browser counts once a day. Without Only Tools admins. A dash means nobody has been counted yet.',
  // Users
  invite: 'Invite', searchEmail: 'Search by email', userCount: '{n} users', userCountOne: '1 user', disabled: 'disabled',
  noUsers: 'No users found.', back: 'Back', active: 'Active', disabledChip: 'Disabled', joined: 'Joined {date}',
  roles: 'Roles', app: 'App', access: 'Access', admin: 'Admin', platformAdmin: 'Only Tools admin',
  rolesHint: 'Changes reach the user\'s apps within an hour, or right away after "Sign out everywhere".',
  account: 'Account', signOutAll: 'Sign out everywhere', disable: 'Disable account', enable: 'Enable account',
  disableConfirm: 'Disable {email}? They lose access to every app.', accessOf: '{app} access', adminOf: '{app} admin',
  email: 'Email', inviteHint: 'They get an email with a temporary password for onlytools.click.',
  sending: 'Sending…', sendInvite: 'Send invite',
  // Access requests
  leads: 'Business enquiries', noLeads: 'No enquiries yet. They come from onlytools.click/pilot and are deleted after 90 days.',
  leadDelete: 'Delete', leadDeleteConfirm: 'Delete the enquiry from {contact}?',
  requests: 'Access requests', requestsTotal: 'Asked so far: {list}', noRequests: 'No requests are waiting.',
  approve: 'Approve', decline: 'Decline', declineConfirm: 'Decline and delete the request from {email}?',
  approvedInvited: '{email}: access to {app} is open, the invite email is sent.',
  approvedExisting: '{email}: access to {app} is open. They already had an account, so no email was sent.', writeThem: 'Write to them',
  // Errors
  timeWindow: 'Time window', h1: '1 h', h24: '24 h', d7: '7 days', searching: 'Searching the logs…', alarms: 'Alarms',
  firing: '{n} firing', allOk: 'All OK', noAlarms: 'No alarms are set up.', logLines: 'Error log lines',
  updating: 'Updating…', inWindow: '{n} in the last {window}', noErrorsWindow: 'No errors in this window.',
  // Blog posts
  posts: 'Blog posts', post: 'Post', postNew: 'New post', noPosts: 'No posts yet.',
  draft: 'Draft', published: 'Published', postsHint: 'Published posts appear at onlytools.click/blog within about a minute.', postRestored: 'Restored text you had not saved.',
  postDiscard: 'Discard it', postLang: 'Language of the text', postLangHint: 'One language is enough. The post is listed only in the languages you fill in.', postTitle: 'Title',
  postBody: 'Text', postFormat: 'Formatting', fmtHeading: 'Heading', fmtBold: 'Bold',
  fmtList: 'List', fmtLink: 'Link', postBodyHint: 'Leave an empty line between paragraphs.', postDescription: 'Short description',
  postDescriptionHint: 'For the post list and Google. Leave it empty to use the first paragraph.', postDate: 'Date', postAbout: 'About', aboutBusiness: 'For business',
  postAddress: 'Address', postAddressLocked: 'It stays the same so that shared links keep working.', postIsLive: 'Published. It will be on the site within about a minute.', postIsDraft: 'Saved. Only admins can see it.',
  postOpen: 'Open the post', postPublish: 'Publish', postUpdate: 'Update on the site', postSaveDraft: 'Save draft',
  postPreview: 'Preview', postUnpublish: 'Take off the site', postDelete: 'Delete', postDeleteConfirm: 'Delete “{title}” for good?',
  postClose: 'Close',
  // Billing
  billing: 'Plus & donations', subsActive: 'Plus subscribers', subsSplit: '{m} monthly · {y} yearly · {l} lifetime',
  mrr: 'Monthly recurring', mrrUnit: 'from subscriptions that renew', revenueMonth: 'Paid this month',
  revenueTotal: 'All time {v}', donationsTotal: 'Donations {v}', feesTotal: 'monobank fees {v}',
  canceling: '{n} canceling', pastDue: '{n} card failed', byMonth: 'Revenue by month', plusLegend: 'Plus', donationsLegend: 'Donations',
  subscribers: 'Subscribers', noSubscribers: 'No subscribers yet.', recentPayments: 'Recent payments', noPayments: 'No payments yet.',
  planMonthly: 'Monthly', planYearly: 'Yearly', planLifetime: 'Lifetime', until: 'until {date}', forLife: 'for life',
  stActive: 'Active', stCanceled: 'Canceling', stPast_due: 'Card failed', stExpired: 'Ended',
  kindPlus: 'Plus', kindRenewal: 'Renewal', kindDonation: 'Donation', anonymous: 'Anonymous',
}
type Key = keyof typeof en

const uk: Record<Key, string> = {
  loading: 'Завантаження…', noAccess: 'Немає доступу', noAccessText: 'Адмін-панель доступна лише адміністраторам Only Tools.',
  backHome: 'Назад до Only Tools', overview: 'Огляд', users: 'Користувачі', errors: 'Помилки',
  language: 'Мова',
  more: 'Ще', costs: 'Витрати', openApp: 'Відкрити застосунок', openSite: 'Сайт Only Tools', signOut: 'Вийти', signedInAs: 'Ви увійшли як {email}',
  loadAndCost: 'Навантаження й витрати', noAppData: 'Про цей застосунок ще немає даних.', allApps: 'Усі', ofLatest: '{n} серед останніх {max}',
  refresh: 'Оновити', refreshing: 'Оновлення…', updated: 'Оновлено {when} · оновлюється щодня',
  awsMonth: 'AWS цього місяця', ofBudget: 'з бюджету {budget}', forecast: 'Прогноз {v}', lastMonth: 'Минулий місяць {v}',
  dailyCost: 'Витрати по днях, цей місяць', dailyCostAria: 'Щоденні витрати AWS цього місяця', costLag: 'Дані про витрати AWS запізнюються до доби.',
  accounts: 'Акаунти Only Tools', accountsUnit: 'доступів до застосунків у спільному акаунті',
  apps: 'Застосунки', errors7d: '{n} помилок / 7 дн', noErrors: 'Без помилок', usersUnit: 'користувачів', ownSignIn: 'у власному вході',
  requests7d: 'запитів / 7 дн', thisMonth: 'цього місяця', requestsAria: '{app}: запити по днях, останні 30 днів',
  requestsDaily: 'Запити по днях, останні 30 днів', shared: 'Спільне й без тегів',
  sharedUnit: 'цього місяця (DNS, податки, ресурси без тегів)',
  people: 'Люди', peopleMissing: 'Даних ще немає. Вони зʼявляться після наступного щоденного оновлення.',
  peopleSince: 'Рахуємо з {date}.', peopleNone: 'Поки нікого не пораховано.',
  peopleHint: 'Без адмінів Only Tools. «Повернулись» — відкрили застосунок знову через 7 чи більше днів після першого візиту, з тих, хто вперше прийшов щонайменше тиждень тому. Риска означає, що казати ще зарано.',
  came: 'прийшли', started: 'почали', returned: 'повернулись', ofN: '{v} із {n}',
  startedCarlog: 'Почали: додали запис про обслуговування.', startedFoodlog: 'Почали: записали їжу в щоденник.',
  startedMoneylog: 'Почали: є хоча б одна операція.',
  sites: 'Сайти', siteWeek: '7 днів (до того: {n})', siteMonth: '30 днів', siteCost: 'AWS цього місяця',
  sitesHint: 'Відвідувачі: кожен браузер рахується раз на день. Без адмінів Only Tools. Риска означає, що ще нікого не пораховано.',
  invite: 'Запросити', searchEmail: 'Пошук за email', userCount: 'Користувачів: {n}', userCountOne: '1 користувач', disabled: 'вимкнено',
  noUsers: 'Нікого не знайдено.', back: 'Назад', active: 'Активний', disabledChip: 'Вимкнений', joined: 'З нами з {date}',
  roles: 'Ролі', app: 'Застосунок', access: 'Доступ', admin: 'Адмін', platformAdmin: 'Адмін Only Tools',
  rolesHint: 'Зміни дійдуть до застосунків користувача протягом години або одразу після «Вийти всюди».',
  account: 'Акаунт', signOutAll: 'Вийти всюди', disable: 'Вимкнути акаунт', enable: 'Увімкнути акаунт',
  disableConfirm: 'Вимкнути {email}? Користувач втратить доступ до всіх застосунків.', accessOf: 'Доступ до {app}', adminOf: 'Адмін {app}',
  email: 'Email', inviteHint: 'Користувач отримає лист із тимчасовим паролем для onlytools.click.',
  sending: 'Надсилаємо…', sendInvite: 'Надіслати запрошення',
  leads: 'Заявки від бізнесу', noLeads: 'Заявок поки немає. Вони надходять з onlytools.click/pilot і видаляються через 90 днів.',
  leadDelete: 'Видалити', leadDeleteConfirm: 'Видалити заявку від {contact}?',
  requests: 'Заявки на доступ', requestsTotal: 'Усього просили: {list}', noRequests: 'Нових заявок немає.',
  approve: 'Відкрити доступ', decline: 'Відхилити', declineConfirm: 'Відхилити й видалити заявку від {email}?',
  approvedInvited: '{email}: доступ до {app} відкрито, лист із запрошенням надіслано.',
  approvedExisting: '{email}: доступ до {app} відкрито. Акаунт уже був, тому лист не надсилався.', writeThem: 'Написати',
  timeWindow: 'Період', h1: '1 год', h24: '24 год', d7: '7 днів', searching: 'Шукаємо в логах…', alarms: 'Тривоги',
  firing: 'Спрацювало: {n}', allOk: 'Усе гаразд', noAlarms: 'Тривоги не налаштовані.', logLines: 'Рядки з помилками',
  updating: 'Оновлення…', inWindow: '{n} за {window}', noErrorsWindow: 'За цей період помилок немає.',
  // Blog posts
  posts: 'Дописи в блозі', post: 'Допис', postNew: 'Новий допис', noPosts: 'Дописів поки немає.',
  draft: 'Чернетка', published: 'Опубліковано', postsHint: 'Опубліковані дописи з’являються на onlytools.click/blog приблизно за хвилину.', postRestored: 'Відновлено текст, який ви не зберегли.',
  postDiscard: 'Відкинути', postLang: 'Мова тексту', postLangHint: 'Достатньо однієї мови. Допис видно в списку лише тими мовами, які ви заповнили.', postTitle: 'Заголовок',
  postBody: 'Текст', postFormat: 'Форматування', fmtHeading: 'Підзаголовок', fmtBold: 'Жирний',
  fmtList: 'Список', fmtLink: 'Посилання', postBodyHint: 'Між абзацами залишайте порожній рядок.', postDescription: 'Короткий опис',
  postDescriptionHint: 'Для списку дописів і Google. Якщо порожньо, візьмемо перший абзац.', postDate: 'Дата', postAbout: 'Про що', aboutBusiness: 'Для бізнесу',
  postAddress: 'Адреса', postAddressLocked: 'Не змінюється, щоб уже надіслані посилання працювали.', postIsLive: 'Опубліковано. На сайті з’явиться приблизно за хвилину.', postIsDraft: 'Збережено. Бачать лише адміни.',
  postOpen: 'Відкрити допис', postPublish: 'Опублікувати', postUpdate: 'Оновити на сайті', postSaveDraft: 'Зберегти чернетку',
  postPreview: 'Перегляд', postUnpublish: 'Зняти з публікації', postDelete: 'Видалити', postDeleteConfirm: 'Видалити «{title}» назавжди?',
  postClose: 'Закрити',
  // Billing
  billing: 'Plus і донати', subsActive: 'Підписники Plus', subsSplit: '{m} щомісяця · {y} щороку · {l} назавжди',
  mrr: 'Щомісячний дохід', mrrUnit: 'з підписок, що продовжуються', revenueMonth: 'Оплачено цього місяця',
  revenueTotal: 'За весь час {v}', donationsTotal: 'Донати {v}', feesTotal: 'комісія monobank {v}',
  canceling: '{n} скасовують', pastDue: '{n} картка не пройшла', byMonth: 'Дохід за місяцями', plusLegend: 'Plus', donationsLegend: 'Донати',
  subscribers: 'Підписники', noSubscribers: 'Поки немає підписників.', recentPayments: 'Останні платежі', noPayments: 'Поки немає платежів.',
  planMonthly: 'Щомісяця', planYearly: 'Щороку', planLifetime: 'Назавжди', until: 'до {date}', forLife: 'назавжди',
  stActive: 'Активна', stCanceled: 'Скасовується', stPast_due: 'Картка не пройшла', stExpired: 'Закінчилась',
  kindPlus: 'Plus', kindRenewal: 'Продовження', kindDonation: 'Донат', anonymous: 'Анонімно',
}

const ru: Record<Key, string> = {
  loading: 'Загрузка…', noAccess: 'Нет доступа', noAccessText: 'Админ-панель доступна только администраторам Only Tools.',
  backHome: 'Назад в Only Tools', overview: 'Обзор', users: 'Пользователи', errors: 'Ошибки',
  language: 'Язык',
  more: 'Ещё', costs: 'Расходы', openApp: 'Открыть приложение', openSite: 'Сайт Only Tools', signOut: 'Выйти', signedInAs: 'Вы вошли как {email}',
  loadAndCost: 'Нагрузка и расходы', noAppData: 'Об этом приложении ещё нет данных.', allApps: 'Все', ofLatest: '{n} среди последних {max}',
  refresh: 'Обновить', refreshing: 'Обновление…', updated: 'Обновлено {when} · обновляется ежедневно',
  awsMonth: 'AWS в этом месяце', ofBudget: 'из бюджета {budget}', forecast: 'Прогноз {v}', lastMonth: 'Прошлый месяц {v}',
  dailyCost: 'Расходы по дням, этот месяц', dailyCostAria: 'Ежедневные расходы AWS в этом месяце', costLag: 'Данные о расходах AWS запаздывают до суток.',
  accounts: 'Аккаунты Only Tools', accountsUnit: 'доступов к приложениям в общем аккаунте',
  apps: 'Приложения', errors7d: '{n} ошибок / 7 дн', noErrors: 'Без ошибок', usersUnit: 'пользователей', ownSignIn: 'в собственном входе',
  requests7d: 'запросов / 7 дн', thisMonth: 'в этом месяце', requestsAria: '{app}: запросы по дням, последние 30 дней',
  requestsDaily: 'Запросы по дням, последние 30 дней', shared: 'Общее и без тегов',
  sharedUnit: 'в этом месяце (DNS, налоги, ресурсы без тегов)',
  people: 'Люди', peopleMissing: 'Данных ещё нет. Они появятся после следующего ежедневного обновления.',
  peopleSince: 'Считаем с {date}.', peopleNone: 'Пока никто не посчитан.',
  peopleHint: 'Без админов Only Tools. «Вернулись» — открыли приложение снова через 7 или больше дней после первого визита, из тех, кто впервые пришёл хотя бы неделю назад. Прочерк значит, что говорить ещё рано.',
  came: 'пришли', started: 'начали', returned: 'вернулись', ofN: '{v} из {n}',
  startedCarlog: 'Начали: добавили запись об обслуживании.', startedFoodlog: 'Начали: записали еду в дневник.',
  startedMoneylog: 'Начали: есть хотя бы одна операция.',
  sites: 'Сайты', siteWeek: '7 дней (до того: {n})', siteMonth: '30 дней', siteCost: 'AWS в этом месяце',
  sitesHint: 'Посетители: каждый браузер считается раз в день. Без админов Only Tools. Прочерк означает, что ещё никого не посчитали.',
  invite: 'Пригласить', searchEmail: 'Поиск по email', userCount: 'Пользователей: {n}', userCountOne: '1 пользователь', disabled: 'отключён',
  noUsers: 'Никого не найдено.', back: 'Назад', active: 'Активен', disabledChip: 'Отключён', joined: 'С нами с {date}',
  roles: 'Роли', app: 'Приложение', access: 'Доступ', admin: 'Админ', platformAdmin: 'Админ Only Tools',
  rolesHint: 'Изменения дойдут до приложений пользователя в течение часа или сразу после «Выйти везде».',
  account: 'Аккаунт', signOutAll: 'Выйти везде', disable: 'Отключить аккаунт', enable: 'Включить аккаунт',
  disableConfirm: 'Отключить {email}? Пользователь потеряет доступ ко всем приложениям.', accessOf: 'Доступ к {app}', adminOf: 'Админ {app}',
  email: 'Email', inviteHint: 'Пользователь получит письмо с временным паролем для onlytools.click.',
  sending: 'Отправляем…', sendInvite: 'Отправить приглашение',
  leads: 'Заявки от бизнеса', noLeads: 'Заявок пока нет. Они приходят с onlytools.click/pilot и удаляются через 90 дней.',
  leadDelete: 'Удалить', leadDeleteConfirm: 'Удалить заявку от {contact}?',
  requests: 'Заявки на доступ', requestsTotal: 'Всего просили: {list}', noRequests: 'Новых заявок нет.',
  approve: 'Открыть доступ', decline: 'Отклонить', declineConfirm: 'Отклонить и удалить заявку от {email}?',
  approvedInvited: '{email}: доступ к {app} открыт, письмо с приглашением отправлено.',
  approvedExisting: '{email}: доступ к {app} открыт. Аккаунт уже был, поэтому письмо не отправлялось.', writeThem: 'Написать',
  timeWindow: 'Период', h1: '1 ч', h24: '24 ч', d7: '7 дней', searching: 'Ищем в логах…', alarms: 'Тревоги',
  firing: 'Сработало: {n}', allOk: 'Всё в порядке', noAlarms: 'Тревоги не настроены.', logLines: 'Строки с ошибками',
  updating: 'Обновление…', inWindow: '{n} за {window}', noErrorsWindow: 'За этот период ошибок нет.',
  // Blog posts
  posts: 'Посты в блоге', post: 'Пост', postNew: 'Новый пост', noPosts: 'Постов пока нет.',
  draft: 'Черновик', published: 'Опубликован', postsHint: 'Опубликованные посты появляются на onlytools.click/blog примерно через минуту.', postRestored: 'Восстановлен текст, который вы не сохранили.',
  postDiscard: 'Отбросить', postLang: 'Язык текста', postLangHint: 'Достаточно одного языка. Пост виден в списке только на тех языках, которые вы заполнили.', postTitle: 'Заголовок',
  postBody: 'Текст', postFormat: 'Форматирование', fmtHeading: 'Подзаголовок', fmtBold: 'Жирный',
  fmtList: 'Список', fmtLink: 'Ссылка', postBodyHint: 'Между абзацами оставляйте пустую строку.', postDescription: 'Короткое описание',
  postDescriptionHint: 'Для списка постов и Google. Если пусто, возьмём первый абзац.', postDate: 'Дата', postAbout: 'О чём', aboutBusiness: 'Для бизнеса',
  postAddress: 'Адрес', postAddressLocked: 'Не меняется, чтобы уже отправленные ссылки работали.', postIsLive: 'Опубликован. На сайте появится примерно через минуту.', postIsDraft: 'Сохранён. Видят только админы.',
  postOpen: 'Открыть пост', postPublish: 'Опубликовать', postUpdate: 'Обновить на сайте', postSaveDraft: 'Сохранить черновик',
  postPreview: 'Предпросмотр', postUnpublish: 'Снять с публикации', postDelete: 'Удалить', postDeleteConfirm: 'Удалить «{title}» навсегда?',
  postClose: 'Закрыть',
  // Billing
  billing: 'Plus и донаты', subsActive: 'Подписчики Plus', subsSplit: '{m} ежемесячно · {y} ежегодно · {l} навсегда',
  mrr: 'Ежемесячный доход', mrrUnit: 'с продлевающихся подписок', revenueMonth: 'Оплачено в этом месяце',
  revenueTotal: 'За всё время {v}', donationsTotal: 'Донаты {v}', feesTotal: 'комиссия monobank {v}',
  canceling: '{n} отменяют', pastDue: '{n} карта не прошла', byMonth: 'Доход по месяцам', plusLegend: 'Plus', donationsLegend: 'Донаты',
  subscribers: 'Подписчики', noSubscribers: 'Пока нет подписчиков.', recentPayments: 'Последние платежи', noPayments: 'Пока нет платежей.',
  planMonthly: 'Ежемесячно', planYearly: 'Ежегодно', planLifetime: 'Навсегда', until: 'до {date}', forLife: 'навсегда',
  stActive: 'Активна', stCanceled: 'Отменяется', stPast_due: 'Карта не прошла', stExpired: 'Закончилась',
  kindPlus: 'Plus', kindRenewal: 'Продление', kindDonation: 'Донат', anonymous: 'Анонимно',
}

const DICT: Record<Lang, Record<Key, string>> = { en, uk, ru }
export const LOCALE: Record<Lang, string> = { en: 'en-US', uk: 'uk-UA', ru: 'ru-RU' }

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: Key, vars?: Record<string, string | number>) => string }
const I18n = createContext<Ctx | null>(null)

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const setLang = (l: Lang) => { saveLang(l); setLangState(l) }
  const t: Ctx['t'] = (k, vars) =>
    DICT[lang][k].replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? `{${name}}`))
  return <I18n.Provider value={{ lang, setLang, t }}>{children}</I18n.Provider>
}

export function useT(): Ctx {
  const ctx = useContext(I18n)
  if (!ctx) throw new Error('useT outside LangProvider')
  return ctx
}

export function LangSwitch() {
  const { lang, setLang, t } = useT()
  return (
    <div className="ot-segment lang-switch" role="group" aria-label={t('language')}>
      {LANGS.map((l) => (
        <button key={l.code} lang={l.code} title={l.name} aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>{l.label}</button>
      ))}
    </div>
  )
}
