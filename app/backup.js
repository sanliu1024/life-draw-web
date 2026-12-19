const nativeApp = window.Capacitor?.isNativePlatform()
const endpoint = window.LIFE_DRAW_SYNC_ENDPOINT || (nativeApp ? 'https://life-draw-k7p32.featheryislet64.chatgpt.site/api/cards' : '/api/cards')
const linkKey = 'life-draw.sync.v1'
const message = text => { el('status').textContent = text }
const snapshot = () => JSON.stringify(cards)
async function fingerprint() {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(snapshot()))
  return Array.from(new Uint8Array(bytes)).join('.')
}
let link
try {
  link = JSON.parse(localStorage.getItem(linkKey))
} catch {
  link = null
}

function validate(items) {
  const ids = new Set()
  if (!Array.isArray(items) || items.some(item => {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)) return true
    ids.add(item.id)
    return typeof item.title !== 'string' || !item.title.trim() || item.title.length > 48 ||
      typeof item.note !== 'string' || item.note.length > 160 ||
      !groups.slice(1).includes(item.group) || !Number.isSafeInteger(item.done) ||
      item.done < 0 || item.done > 8640000000000000
  })) throw Error('卡包格式不正确，本机数据未修改。')
  return items
}
function refreshSettings() {
  el('stats').textContent = '本机共 ' + cards.length + ' 张卡片，已完成 ' + cards.filter(c => c.done).length + ' 张'
  el('connected').hidden = !link
  el('create').parentElement.hidden = !!link
  el('code').value = link?.code || ''
  el('code').readOnly = !!link
  el('code').type = link ? 'password' : 'text'
  el('syncTitle').textContent = link ? '已连接个人卡包' : '跨设备同步'
  el('syncHelp').textContent = link ? '持码人可以读写卡包，请妥善保管同步码。' : window.LIFE_DRAW_SYNC_ENDPOINT ? '跨设备同步需要能连接云端。网络不通时，请使用下方导出和导入功能迁移卡片。' : '首次使用请创建同步码，换设备时用同一个码连接。'
  message(link ? '更改后点「立即同步」，再在另一台设备点一次。' : '备份文件仅包含卡片和完成记录。')
}
el('data').onclick = () => {
  refreshSettings()
  el('settings').showModal()
}
el('dismiss').onclick = () => el('settings').close()
el('saveFile').onclick = async () => {
  const name = 'LifeDraw-' + Date.now() + '.json'
  const data = JSON.stringify({version:1,cards})
  try {
    if (nativeApp) {
      const {Filesystem,Share} = window.Capacitor.Plugins
      const {uri} = await Filesystem.writeFile({path:name,data,directory:'CACHE',encoding:'utf8'})
      await Share.share({files:[uri],dialogTitle:'保存卡包备份'})
    } else {
      const anchor = document.createElement('a')
      anchor.download = name
      anchor.href = URL.createObjectURL(new Blob([data],{type:'application/json'}))
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(anchor.href),60000)
    }
    message('请在系统中选择保存位置。')
  } catch { message('导出已取消或保存失败，请重试。') }
}
el('restore').onclick = () => el('file').click()
el('file').onchange = async event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  try {
    const backup = JSON.parse(await file.text())
    if (backup.version !== 1) throw Error()
    const next = validate(backup.cards)
    if (confirm('用备份中的 ' + next.length + ' 张卡片替换本机 ' + cards.length + ' 张卡片？') && update(next)) {
      refreshSettings()
      message('已恢复到本机。')
    }
  } catch { message('无法读取，请选择生活抽卡导出的 JSON 文件。') }
}
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(link.code)
    message('已复制，请仅用于自己的设备。')
  } catch {
    el('code').type = 'text'
    el('code').select()
    message('请长按选中的同步码复制。')
  }
}
el('unlink').onclick = () => {
  if (!confirm('请先保存同步码。断开后，本机卡片和云端副本都会保留。')) return
  localStorage.removeItem(linkKey)
  link = null
  refreshSettings()
}
async function request(code, revision) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(),20000)
  try {
    const body = JSON.stringify({code,revision,cards:revision === undefined ? undefined : cards})
    const response = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,signal:controller.signal,credentials:'omit'})
    if (response.status === 404) throw Error('未找到卡包，请检查同步码。')
    if (response.status === 409) throw Error('其他设备已更新，请再次同步。')
    if (response.status === 413) throw Error('卡包超过云端大小限制，请使用文件备份。')
    if (!response.ok) throw Error('云端暂时不可用，请稍后重试。')
    return await response.json()
  } finally { clearTimeout(timeout) }
}
function resolveConflict(incoming) {
  const dialog = el('conflict')
  const describe = list => list.length + ' 张，完成 ' + list.filter(item => item.done).length + ' 张'
  el('localWins').textContent = '保留本机 · ' + describe(cards)
  el('cloudWins').textContent = '保留云端 · ' + describe(incoming)
  dialog.returnValue = 'cancel'
  return new Promise(resolve => {
    dialog.onclose = () => resolve(dialog.returnValue)
    dialog.showModal()
  })
}
async function synchronize(action) {
  const code = action === 'create' ?
    Array.from(crypto.getRandomValues(new Uint8Array(20)),n => n.toString(16).padStart(2,'0')).join('') :
    el('code').value.trim().toLowerCase()
  if (!/^[a-f0-9]{40}$/.test(code)) return message('请输入完整的 40 位同步码。')
  const controls = el('settings').querySelectorAll('button,input')
  controls.forEach(control => control.disabled = true)
  el('settings').oncancel = e => e.preventDefault()
  message('正在连接云端…')
  try {
    let revision
    if (action === 'create') {
      revision = (await request(code,0)).revision
    } else {
      const remote = await request(code)
      revision = remote.revision
      const incoming = validate(remote.cards)
      if (snapshot() !== JSON.stringify(incoming)) {
        const changed = link && link.hash !== await fingerprint()
        const conflict = changed && link.revision !== revision
        const direction = conflict ? await resolveConflict(incoming) : changed ? 'upload' : 'download'
        if (direction === 'cancel') return message('已取消，两个版本均已保留。')
        if (direction === 'upload') {
          revision = (await request(code,revision)).revision
        } else if ((!link && !confirm('使用云端 ' + incoming.length + ' 张卡片替换本机 ' + cards.length + ' 张？取消将保留两边数据。')) || !update(incoming)) {
          return message('已取消，卡包未同步。')
        }
      }
    }
    const nextLink = {code,revision,hash:await fingerprint()}
    localStorage.setItem(linkKey,JSON.stringify(nextLink))
    link = nextLink
    refreshSettings()
    message('同步完成。换设备前请先同步，切换后再同步一次。')
  } catch (error) {
    message(error instanceof TypeError || error.name === 'AbortError' ? '网络连接失败，请稍后再试。' : error.message)
  } finally {
    controls.forEach(control => control.disabled = false)
    el('settings').oncancel = null
  }
}
for (const action of ['create','connect','sync']) el(action).onclick = () => synchronize(action)
