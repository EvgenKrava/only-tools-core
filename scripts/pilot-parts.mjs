// The interactive parts of a sales page (:::demo and :::lead-form in the markdown). The markup and texts are
// built here in the page's language; /pilot.js brings them to life.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const T = {
  en: {
    client: 'Customer’s phone', admin: 'Your admin panel', shop: 'Bolt & Nut repairs', tag: 'Example, data stays in your browser',
    ask: 'What needs fixing?', items: ['Coffee machine', 'Electric scooter', 'Laptop'], what: 'What is wrong?', whatValue: 'Won’t turn on',
    send: 'Send request', order: 'Order', again: 'New request', steps: ['Received', 'In repair', 'Ready to pick up'],
    clientNotes: ['We got your request.', 'The technician is working on it.', 'Done. Come and pick it up!'],
    next: ['Start repair', 'Mark as ready', 'Hand over'], given: 'Handed over', fresh: 'new', orders: 'Orders', open: 'open',
    seed: [['1041', 'Vacuum cleaner', 'Loses suction', 1], ['1040', 'Bicycle', 'Rear brake', 2]],
    task: 'What should the app do?', taskHint: 'For example: customers check whether their order is ready.',
    business: 'Your business: site or Instagram (optional)', contact: 'Where to reply: email, Telegram or phone',
    go: 'Send', sending: 'Sending…', legal: 'I use this only to answer you and delete it after 90 days.', privacy: 'Privacy policy',
    errTask: 'Write a couple of words about the task.', errContact: 'Leave an email, a Telegram name or a phone number.',
    errLimit: 'Too many requests today. Write to {mail}.', errOther: 'Could not send it. Try again or write to {mail}.',
    done: 'Got it, thank you!', doneText: 'I will reply within 1–2 working days.',
  },
  uk: {
    client: 'Телефон клієнта', admin: 'Ваша адмінка', shop: 'Майстерня «Гайка»', tag: 'Приклад, дані лишаються у вашому браузері',
    ask: 'Що потрібно полагодити?', items: ['Кавомашина', 'Електросамокат', 'Ноутбук'], what: 'Що сталося?', whatValue: 'Не вмикається',
    send: 'Залишити заявку', order: 'Замовлення', again: 'Нова заявка', steps: ['Прийнято', 'У роботі', 'Можна забирати'],
    clientNotes: ['Ми отримали вашу заявку.', 'Майстер уже працює.', 'Готово. Приходьте забирати!'],
    next: ['Взяти в роботу', 'Позначити готовим', 'Видати'], given: 'Видано', fresh: 'нова', orders: 'Замовлення', open: 'відкрито',
    seed: [['1041', 'Пилосос', 'Погано тягне', 1], ['1040', 'Велосипед', 'Заднє гальмо', 2]],
    task: 'Що має вміти застосунок?', taskHint: 'Наприклад: клієнт перевіряє, чи готове його замовлення.',
    business: 'Ваш бізнес: сайт або Instagram (необов’язково)', contact: 'Куди відповісти: email, Telegram або телефон',
    go: 'Надіслати', sending: 'Надсилаю…', legal: 'Дані потрібні лише для відповіді, через 90 днів вони видаляються.', privacy: 'Політика конфіденційності',
    errTask: 'Напишіть кілька слів про завдання.', errContact: 'Залиште email, нік у Telegram або номер телефону.',
    errLimit: 'Сьогодні забагато заявок. Напишіть на {mail}.', errOther: 'Не вдалося надіслати. Спробуйте ще раз або напишіть на {mail}.',
    done: 'Дякую, заявку отримав!', doneText: 'Відповім протягом 1–2 робочих днів.',
  },
  ru: {
    client: 'Телефон клиента', admin: 'Ваша админка', shop: 'Мастерская «Гайка»', tag: 'Пример, данные остаются в вашем браузере',
    ask: 'Что нужно починить?', items: ['Кофемашина', 'Электросамокат', 'Ноутбук'], what: 'Что случилось?', whatValue: 'Не включается',
    send: 'Оставить заявку', order: 'Заказ', again: 'Новая заявка', steps: ['Принят', 'В работе', 'Можно забирать'],
    clientNotes: ['Мы получили вашу заявку.', 'Мастер уже работает.', 'Готово. Приходите забирать!'],
    next: ['Взять в работу', 'Отметить готовым', 'Выдать'], given: 'Выдан', fresh: 'новая', orders: 'Заказы', open: 'открыто',
    seed: [['1041', 'Пылесос', 'Плохо тянет', 1], ['1040', 'Велосипед', 'Задний тормоз', 2]],
    task: 'Что должно уметь приложение?', taskHint: 'Например: клиент проверяет, готов ли его заказ.',
    business: 'Ваш бизнес: сайт или Instagram (необязательно)', contact: 'Куда ответить: email, Telegram или телефон',
    go: 'Отправить', sending: 'Отправляю…', legal: 'Данные нужны только для ответа, через 90 дней они удаляются.', privacy: 'Политика конфиденциальности',
    errTask: 'Напишите пару слов о задаче.', errContact: 'Оставьте email, ник в Telegram или номер телефона.',
    errLimit: 'Сегодня слишком много заявок. Напишите на {mail}.', errOther: 'Не удалось отправить. Попробуйте ещё раз или напишите на {mail}.',
    done: 'Спасибо, заявку получил!', doneText: 'Отвечу в течение 1–2 рабочих дней.',
  },
}

const data = (o) => `<script type="application/json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`

export function demo(lang) {
  const t = T[lang]
  return `<div class="demo" id="pilot-demo" data-view="client">
  <div class="demo__tabs ot-segment" role="group"><button type="button" data-view="client" aria-pressed="true">${esc(t.client)}</button><button type="button" data-view="admin" aria-pressed="false">${esc(t.admin)}<i class="demo__dot" hidden></i></button></div>
  <section class="demo__client" aria-label="${esc(t.client)}"><p class="demo__label">${esc(t.client)}</p><div class="phone"><p class="phone__shop">${esc(t.shop)}</p><div class="phone__body" aria-live="polite"></div></div></section>
  <section class="demo__admin" aria-label="${esc(t.admin)}"><p class="demo__label">${esc(t.admin)}</p><div class="desk"><div class="desk__head"><b>${esc(t.orders)}</b><span class="desk__count"></span></div><div class="desk__rows"></div></div></section>
  <p class="demo__tag">${esc(t.tag)}</p>
  ${data({ items: t.items, ask: t.ask, what: t.what, whatValue: t.whatValue, send: t.send, order: t.order, again: t.again, steps: t.steps, clientNotes: t.clientNotes, next: t.next, given: t.given, fresh: t.fresh, open: t.open, seed: t.seed })}
</div>
`
}

export function leadForm(lang, mail, privacyHref) {
  const t = T[lang]
  return `<div class="lead-box" id="lead">
  <form class="lead-form" novalidate>
    <label class="ot-field"><span class="ot-label">${esc(t.task)}</span><textarea class="ot-textarea" name="task" rows="4" maxlength="1500" required aria-describedby="lead-task-hint"></textarea><span class="ot-hint" id="lead-task-hint">${esc(t.taskHint)}</span></label>
    <label class="ot-field"><span class="ot-label">${esc(t.business)}</span><input class="ot-input" name="business" maxlength="200" autocomplete="organization"></label>
    <label class="ot-field"><span class="ot-label">${esc(t.contact)}</span><input class="ot-input" name="contact" maxlength="200" required></label>
    <div class="trap" aria-hidden="true" inert><input name="trap" tabindex="-1" autocomplete="off"></div>
    <p class="lead-err" role="alert" hidden></p>
    <button class="ot-btn ot-btn--block" type="submit">${esc(t.go)}</button>
    <p class="lead-legal">${esc(t.legal)} <a href="${esc(privacyHref)}">${esc(t.privacy)}</a></p>
  </form>
  <div class="lead-done" role="status" tabindex="-1" hidden><b>${esc(t.done)}</b><p>${esc(t.doneText)}</p></div>
  ${data({ mail, go: t.go, sending: t.sending, errTask: t.errTask, errContact: t.errContact, errLimit: t.errLimit, errOther: t.errOther })}
</div>
`
}
