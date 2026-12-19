const el = id => document.getElementById(id)
const groups = ['全部','想吃','想看','想做']
const examples = [
  ['吃一碗热汤面','试一家没去过的小店','给自己做一份三明治','去早市挑两种水果'],
  ['看一部老喜剧','重温最喜欢的电影','看一集自然纪录片','去看一次日落'],
  ['去江边骑车','拍下三种不同的蓝色','给未来的自己写封信','坐公交去一个陌生的站']
]
const key = 'life-draw.cards.v1'
const button = (label, action) => {
  const node = document.createElement('button')
  node.textContent = label
  node.onclick = action
  return node
}
let cards = examples.flatMap((items,index) => items.map(title => ({
  id: String(index) + title, title, group: groups[index+1], note:'', done:0
})))
let writable = true
try {
  const saved = localStorage.getItem(key)
  if (saved !== null) cards = JSON.parse(saved)
} catch {
  writable = false
  alert('无法读取本机卡包，请检查浏览器存储权限后重新打开。')
}
let page = 0
let group = '全部'
let current
let editing
function visible() {
  return cards.filter(card => Boolean(card.done) === (page === 2) &&
    (group === '全部' || group === card.group))
}
let undoTimer
let menuCard
function notify(text, undo) {
  clearTimeout(undoTimer)
  el('notice').textContent = text
  el('undo').hidden = !undo
  el('undo').onclick = undo || null
  el('toast').classList.toggle('onDraw',page === 0)
  el('toast').hidden = false
  undoTimer = setTimeout(() => { el('toast').hidden = true }, undo ? 7500 : 2400)
}
function update(next) {
  try {
    if (!writable) throw Error()
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    alert('保存失败，请检查存储空间和浏览器权限。')
    return false
  }
  el('toast').hidden = true
  cards = next
  current = null
  render()
  return true
}
function changeCard(card, remove = false) {
  const before = cards
  const drawn = current
  const action = remove ? '已删除' : card.done ? '已放回卡包' : '已完成'
  const next = remove ? cards.filter(item => item !== card) :
    cards.map(item => item === card ? {...item, done:item.done ? 0 : Date.now()} : item)
  if (!update(next)) return
  notify(action + ' · ' + card.title, () => {
    if (!update(before)) return
    if (page === 0 && visible().includes(drawn)) current = drawn
    render()
    notify('已撤销')
  })
}
function edit(card) {
  editing = card
  el('heading').textContent = card ? '编辑卡片' : '存一张'
  el('saveCard').textContent = card ? '保存修改' : '存入卡包'
  el('title').value = card?.title || ''
  el('note').value = card?.note || ''
  el('category').value = card?.group || (group === '全部' ? '想做' : group)
  el('category').onchange = () => {
    el('title').placeholder = {想吃:'去吃一碗牛肉面',想看:'看一部老电影',想做:'去江边骑车'}[el('category').value]
  }
  el('category').onchange()
  el('title').setCustomValidity('')
  el('editor').showModal()
}
el('form').onsubmit = event => {
  event.preventDefault()
  const title = el('title').value.trim()
  if (!title) {
    el('title').setCustomValidity('请输入标题')
    return el('title').reportValidity()
  }
  const card = {
    id: editing?.id || Date.now() + '-' + Math.random(),
    done: editing?.done || 0,
    title, note:el('note').value.trim(), group:el('category').value
  }
  const next = editing ? cards.map(item => item === editing ? card : item) : [card,...cards]
  if (update(next)) {
    el('editor').close()
    if (!editing && page === 2) page = 1
    if (!editing) el('search').value = ''
    if (editing && page === 0) current = card
    notify(editing ? '修改已保存' : '已加入卡包')
    if (group !== '全部') group = card.group
    render()
  }
}
el('title').oninput = () => el('title').setCustomValidity('')
function cancelEdit() {
  const modified = el('title').value !== (editing?.title || '') || el('note').value !== (editing?.note || '') ||
    (editing && el('category').value !== editing.group)
  if (!modified || confirm('放弃尚未保存的修改？')) el('editor').close()
}
el('close').onclick = cancelEdit
el('editor').oncancel = event => {
  event.preventDefault()
  cancelEdit()
}
function openMenu(item) {
  menuCard = item
  el('menuTitle').textContent = item.title
  el('menuToggle').textContent = item.done ? '放回卡包' : '标记完成'
  el('menu').showModal()
}
el('menu').onclick = event => {
  if (event.target === el('menu') && event.clientY < el('menu').getBoundingClientRect().top) el('menu').close()
}
el('backMenu').onclick = () => el('menu').close()
el('menuEdit').onclick = () => {
  el('menu').close()
  edit(menuCard)
}
el('menuToggle').onclick = () => {
  el('menu').close()
  changeCard(menuCard)
}
el('remove').onclick = () => {
  el('menu').close()
  changeCard(menuCard,true)
}
el('search').oninput = render
el('add').onclick = () => edit()
el('finish').onclick = () => changeCard(current)
function pick() {
  const pool = visible().filter(item => item !== current)
  if (!pool.length) return edit()
  current = pool[Math.floor(Math.random()*pool.length)]
  render()
  el('card').classList.remove('flip')
  void el('card').offsetWidth
  el('card').classList.add('flip')
}
el('pick').onclick = pick
el('card').onclick = () => current ? edit(current) : pick()
const tabs = [...document.querySelectorAll('nav button')]
tabs.forEach((tab,index) => tab.onclick = () => {
  if (page !== index) el('search').value = ''
  page = index
  el('toast').classList.toggle('onDraw',page === 0)
  render()
  window.scrollTo(0,0)
})
for (const name of groups) {
  if (name !== '全部') el('category').add(new Option(name,name))
  el('filters').append(button(name, () => {
    group = name
    current = null
    render()
  }))
}
function highlight(node, selected) {
  node.classList.toggle('on',selected)
  node.setAttribute('aria-pressed',String(selected))
}
function render() {
  tabs.forEach((tab,index) => highlight(tab,index === page))
  for (const filter of el('filters').children) highlight(filter,filter.textContent === group)
  const items = visible()
  el('draw').hidden = page !== 0
  el('library').hidden = page === 0
  if (page === 0) {
    el('back').hidden = !!current
    el('front').hidden = !current
    el('finish').hidden = !current
    el('back').classList.toggle('empty',!items.length)
    el('card').setAttribute('aria-label',current ? '编辑卡片 ' + current.title : items.length ? '抽一张' : '存一张')
    if (current) {
      el('kind').textContent = '✦  ' + current.group + '  ✦'
      el('result').textContent = current.title
      el('memo').textContent = current.note
      el('front').scrollTop = 0
    }
    el('count').textContent = current ? (items.length === 1 ? '这是最后一张待抽卡片' : '还有 ' + (items.length - 1) + ' 张可以换') : items.length ? group + ' · ' + items.length + ' 张待抽' : '这里暂时没有待抽的卡片'
    el('pick').hidden = !!current && items.length === 1
    el('pick').classList.toggle('primary',!current)
    el('pick').textContent = !items.length || current && items.length === 1 ? '存一张' : current ? '换一张' : '抽一张'
    return
  }
  renderList(items)
}
function renderList(all) {
  const query = el('search').value.trim().toLowerCase()
  const items = all.filter(item => (item.title + ' ' + item.note).toLowerCase().includes(query))
  el('summary').textContent = page === 2 ? '已完成' : '我的卡包'
  el('total').textContent = items.length + ' 张'
  closeSwipe()
  el('list').replaceChildren()
  if (!items.length) el('list').textContent = query ? '没有找到匹配的卡片' : page === 2 ? '这里还没有完成记录' : '点右上角「存一张」添加卡片'
  for (const item of items.sort((a,b) => b.done-a.done)) {
    const row = document.createElement('article')
    const face = document.createElement('div')
    face.className = 'face'
    const toggle = button('', () => changeCard(item))
    toggle.className = item.done ? 'check checked' : 'check'
    toggle.setAttribute('aria-label', (item.done ? '放回卡包' : '标记完成') + '「' + item.title + '」')
    const detail = button(item.title, () => edit(item))
    detail.className = 'detail'
    detail.setAttribute('aria-label','编辑卡片：' + item.title)
    detail.dataset.group = item.group
    const info = document.createElement('small')
    const date = item.done ? new Date(item.done).toLocaleDateString('zh-CN') : ''
    const tag = document.createElement('span')
    tag.textContent = item.group
    info.append(tag, [date,item.note].filter(Boolean).join(' · '))
    detail.append(info)
    const more = button('', () => openMenu(item))
    more.className = 'more'
    more.setAttribute('aria-label','更多操作：' + item.title)
    face.append(toggle,detail,more)
    const remove = button('删除', () => changeCard(item,true))
    remove.className = 'swipeDelete'
    remove.tabIndex = -1
    row.append(remove,face)
    swipe(row,face)
    el('list').append(row)
  }
}
let opened
function closeSwipe() {
  opened?.classList.remove('revealed')
  opened = null
}
document.addEventListener('pointerdown',event => {
  if (!opened?.contains(event.target)) closeSwipe()
})
function swipe(row,face) {
  let start
  face.onpointerdown = event => {
    if (event.pointerType === 'mouse') return
    start = {x:event.clientX,y:event.clientY,offset:opened === row ? -86 : 0}
  }
  const reset = () => {
    start = null
    row.classList.remove('dragging')
    face.style.transform = ''
  }
  face.onpointercancel = reset
  face.onpointermove = event => {
    if (!start) return
    const dx = event.clientX - start.x
    if (Math.abs(dx) < 8 || Math.abs(event.clientY - start.y) > Math.abs(dx)) return
    row.classList.add('dragging')
    face.style.transform = 'translateX(' + Math.max(-86, Math.min(0,start.offset + dx)) + 'px)'
  }
  face.onpointerup = event => {
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    reset()
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy)*1.5) return
    event.preventDefault()
    closeSwipe()
    if (dx < 0) {
      row.classList.add('revealed')
      opened = row
    }
    const stop = e => { e.stopPropagation(); e.preventDefault() }
    face.addEventListener('click',stop,{capture:true,once:true})
    setTimeout(() => face.removeEventListener('click',stop,true),350)
  }
}
window.addEventListener('storage',event => {
  if (event.key === key || event.key === 'life-draw.sync.v1') {
    el('editor').close()
    location.reload()
  }
})
render()
if (!window.Capacitor?.isNativePlatform() && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => console.warn('离线缓存不可用'))
}
