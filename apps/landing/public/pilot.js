// The live example and the enquiry form of /pilot. Texts and markup come from scripts/pilot-parts.mjs.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const texts = (el) => JSON.parse(el.querySelector('script[type="application/json"]').textContent)

// ---- the example: one list of orders, seen by the customer and by the owner ----
const box = document.getElementById('pilot-demo')
if (box) {
  const t = texts(box)
  const phone = box.querySelector('.phone__body')
  const rows = box.querySelector('.desk__rows')
  const dot = box.querySelector('.demo__dot')
  const orders = t.seed.map(([id, item, note, step]) => ({ id, item, note, step }))
  let mine = null
  let nextId = 1042

  const drawPhone = () => {
    phone.innerHTML = mine ? `
      <p class="phone__order">${esc(t.order)} № ${mine.id}</p>
      <p class="phone__item">${esc(mine.item)}</p>
      <ol class="track">${t.steps.map((s, i) => `<li class="${i < mine.step ? 'is-done' : i === Math.min(mine.step, 2) ? 'is-now' : ''}">${esc(s)}</li>`).join('')}</ol>
      <p class="phone__note">${esc(mine.step > 2 ? t.given : t.clientNotes[mine.step])}</p>
      ${mine.step > 2 ? `<button type="button" class="ot-btn ot-btn--block" data-again>${esc(t.again)}</button>` : ''}` : `
      <form>
        <fieldset><legend>${esc(t.ask)}</legend>${t.items.map((x, i) => `<label class="opt"><input type="radio" name="item" value="${esc(x)}"${i ? '' : ' checked'}><span>${esc(x)}</span></label>`).join('')}</fieldset>
        <label class="phone__what"><span>${esc(t.what)}</span><input class="ot-input" name="note" maxlength="60" value="${esc(t.whatValue)}"></label>
        <button class="ot-btn ot-btn--block">${esc(t.send)}</button>
      </form>`
  }
  const drawDesk = () => {
    box.querySelector('.desk__count').textContent = `${orders.filter((o) => o.step < 3).length} ${t.open}`
    rows.innerHTML = orders.map((o) => `
      <div class="order${o === mine ? ' order--mine' : ''}" data-step="${o.step}">
        <div class="order__what"><b>${esc(o.item)}</b><span>№ ${o.id} · ${esc(o.note)}</span></div>
        <span class="order__state">${esc(o.step > 2 ? t.given : o === mine && !o.step ? t.fresh : t.steps[o.step])}</span>
        ${o.step < 3 ? `<button type="button" class="ot-btn ot-btn--sm" data-id="${o.id}">${esc(t.next[o.step])}</button>` : ''}
      </div>`).join('')
  }
  const view = (v) => {
    box.dataset.view = v
    box.querySelectorAll('.demo__tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)))
    if (v === 'admin') dot.hidden = true
  }

  box.querySelector('.demo__tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) view(b.dataset.view) })
  phone.addEventListener('submit', (e) => {
    e.preventDefault()
    const f = new FormData(e.target)
    mine = { id: String(nextId++), item: f.get('item'), note: String(f.get('note')).trim() || '…', step: 0 }
    orders.unshift(mine)
    orders.length = Math.min(orders.length, 4)
    dot.hidden = box.dataset.view === 'admin'
    drawPhone(); drawDesk()
  })
  phone.addEventListener('click', (e) => { if (e.target.closest('[data-again]')) { mine = null; drawPhone(); drawDesk() } })
  rows.addEventListener('click', (e) => {
    const id = e.target.closest('[data-id]')?.dataset.id
    const o = orders.find((x) => x.id === id)
    if (!o) return
    o.step++
    drawDesk()
    if (o === mine) drawPhone()
    // The last step has no button: the focus moves to the next order that has one.
    ;(rows.querySelector(`[data-id="${id}"]`) ?? rows.querySelector('[data-id]'))?.focus()
  })
  drawPhone(); drawDesk()
}

// ---- the enquiry form ----
const lead = document.getElementById('lead')
if (lead) {
  const t = texts(lead)
  const form = lead.querySelector('form')
  const err = lead.querySelector('.lead-err')
  const go = form.querySelector('[type="submit"]')
  const fail = (text, field) => {
    err.innerHTML = esc(text).replace('{mail}', `<a href="mailto:${esc(t.mail)}">${esc(t.mail)}</a>`)
    err.hidden = false
    for (const el of [form.elements.task, form.elements.contact]) el.setAttribute('aria-invalid', String(el === field))
    field?.focus()
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (go.disabled) return
    const v = Object.fromEntries(new FormData(form))
    if (!v.task.trim()) return fail(t.errTask, form.elements.task)
    if (v.contact.trim().length < 4) return fail(t.errContact, form.elements.contact)
    err.hidden = true
    go.disabled = true; go.textContent = t.sending
    let status = 0
    try {
      status = (await fetch('/api/access', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'pilot', task: v.task, business: v.business, contact: v.contact, website: v.trap, lang: document.documentElement.lang }),
      })).status
    } catch { /* offline: status stays 0 */ }
    go.disabled = false; go.textContent = t.go
    if (status !== 201) return fail(status === 429 ? t.errLimit : t.errOther)
    form.hidden = true
    const done = lead.querySelector('.lead-done')
    done.hidden = false
    done.focus()
  })
}
