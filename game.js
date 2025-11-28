const state = {
  player: { lv: 1, hp: 20, maxHp: 20, atk: 5, def: 0, tempDefTime: 0, tempDefValue: 0, shieldTime: 0, items: [
    { name: "몬스터 캔디", type: "heal", heal: 10 },
    { name: "버터스카치 파이", type: "heal", heal: 34 },
    { name: "냄새 좋은 나빗", type: "buff_def", value: 3, duration: 10 },
    { name: "유리 방패", type: "shield", duration: 4 }
  ] },
  bossIndex: 0,
  bosses: [],
  turn: "menu",
  bullets: [],
  inBossPhase: false,
  mercyAvailable: false,
  actCount: 0,
  time: 0,
  actHistory: [],
  menuIndex: 0,
  subIndex: 0
  ,attackKeyHandler: null
}

const ui = {
  lv: document.getElementById("lv"),
  hp: document.getElementById("hp"),
  bossName: document.getElementById("bossName"),
  bossHp: document.getElementById("bossHp"),
  dialog: document.getElementById("dialog"),
  menuButtons: Array.from(document.querySelectorAll(".menu-btn")),
  subMenu: document.getElementById("subMenu"),
  subTitle: document.getElementById("subTitle"),
  subOptions: document.getElementById("subOptions"),
  subBack: document.getElementById("subBack"),
  attackOverlay: document.getElementById("attackOverlay"),
  attackCursor: document.querySelector(".attack-cursor"),
  attackConfirm: document.getElementById("attackConfirm")
  ,lvInput: document.getElementById("lvInput")
  ,bossSelect: document.getElementById("bossSelect")
  ,invincibleToggle: document.getElementById("invincibleToggle")
}

const canvas = document.getElementById("battleCanvas")
const ctx = canvas.getContext("2d")

const playerSoul = { x: canvas.width / 2, y: canvas.height / 2, size: 10, speed: 2.4, hitCooldown: 0 }
let audioCtx = null
function getAudio() { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); return audioCtx }
function beep(freq, duration, gain = 0.03) { try { const ac = getAudio(); const osc = ac.createOscillator(); const g = ac.createGain(); osc.type = "square"; osc.frequency.value = freq; g.gain.value = gain; osc.connect(g); g.connect(ac.destination); osc.start(); setTimeout(() => { osc.stop(); osc.disconnect(); g.disconnect() }, duration * 1000) } catch {} }

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }
function rand(a, b) { return Math.random() * (b - a) + a }

function playerDef() {
  return state.player.def + (state.player.tempDefTime > 0 ? state.player.tempDefValue : 0)
}

function difficultyScale() {
  const lv = state.player.lv
  const bi = state.bossIndex
  const s = 1 + bi * 0.15 + (lv - 1) * 0.05
  return Math.min(2.5, s)
}

function save() {
  const data = { player: state.player, bossIndex: state.bossIndex, invincible: state.invincible }
  localStorage.setItem("ut-mini", JSON.stringify(data))
}

function load() {
  const s = localStorage.getItem("ut-mini")
  if (!s) return
  try {
    const d = JSON.parse(s)
    state.player = d.player
    state.bossIndex = d.bossIndex || 0
    state.invincible = !!d.invincible
  } catch {}
}

function setText(t) { ui.dialog.textContent = t; ui.dialog.classList.remove("hidden") }
function clearText() { ui.dialog.textContent = ""; ui.dialog.classList.add("hidden") }

function updateStats() {
  ui.lv.textContent = `LV ${state.player.lv}`
  ui.hp.textContent = `HP ${state.player.hp}/${state.player.maxHp}`
  const b = state.bosses[state.bossIndex]
  ui.bossName.textContent = b.name
  ui.bossHp.textContent = `HP ${b.hp}/${b.maxHp}`
}

function defineBosses() {
  const boss1 = {
    name: "초보 보스",
    maxHp: 200,
    hp: 200,
    atk: 6,
    def: 1,
    phase: 0,
    theme: { color: "#ffffff", shape: "circle", spawnFreq: 280, hitFreq: 520 },
    mercy: { type: "counts", counts: { "칭찬": 2 } },
    patterns: [
      function patternRain() {
        const s = difficultyScale()
        const n = Math.round(8 * (0.6 + s * 0.4))
        beep(280, 0.05)
        for (let i = 0; i < n; i++) {
          spawnBullet(rand(20, canvas.width - 20), -10, 0, rand(1.5, 2.5) * s, 5)
        }
      },
      function patternCircle() {
        const s = difficultyScale()
        const cx = rand(120, canvas.width - 120)
        const cy = rand(80, canvas.height - 80)
        const n = Math.round(10 * (0.7 + s * 0.3))
        beep(280, 0.05)
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2
          spawnBullet(cx, cy, Math.cos(a) * 1.6 * s, Math.sin(a) * 1.6 * s, 5)
        }
      },
      function patternSpiral() {
        const s = difficultyScale()
        let cx = canvas.width / 2
        let cy = canvas.height / 2
        for (let i = 0; i < 10; i++) {
          const rx = rand(80, canvas.width - 80)
          const ry = rand(60, canvas.height - 60)
          if (Math.hypot(rx - playerSoul.x, ry - playerSoul.y) > 60) { cx = rx; cy = ry; break }
        }
        const n = Math.round(16 * (0.6 + s * 0.4))
        beep(280, 0.05)
        for (let i = 0; i < n; i++) {
          const a = state.time * 0.15 + i * 0.4
          spawnBullet(cx, cy, Math.cos(a) * 2.2 * s, Math.sin(a) * 2.2 * s, 4)
        }
      }
    ]
  }

  const boss2 = {
    name: "중급 보스",
    maxHp: 280,
    hp: 280,
    atk: 8,
    def: 2,
    phase: 0,
    theme: { color: "#ffcc00", shape: "diamond", spawnFreq: 240, hitFreq: 500 },
    mercy: { type: "sequence", seq: ["관찰", "칭찬", "도발"], progress: 0 },
    patterns: [
      function patternSweep() {
        const s = difficultyScale()
        const y = rand(40, canvas.height - 40)
        beep(240, 0.05)
        for (let x = 0; x < canvas.width; x += Math.round(28 / (0.6 + s * 0.4))) spawnBullet(x, y, 0, rand(-2.2, 2.2) * s, 5)
      },
      function patternAim() {
        const s = difficultyScale()
        const dx = playerSoul.x - rand(20, canvas.width - 20)
        const dy = playerSoul.y - rand(20, canvas.height - 20)
        const l = Math.hypot(dx, dy)
        const vx = (dx / l) * 2.6 * s
        const vy = (dy / l) * 2.6 * s
        beep(240, 0.05)
        for (let i = 0; i < Math.round(6 * (0.7 + s * 0.3)); i++) spawnBullet(rand(20, canvas.width - 20), rand(20, canvas.height - 20), vx, vy, 5)
      }
    ]
  }

  const boss3 = {
    name: "고급 보스",
    maxHp: 350,
    hp: 350,
    atk: 10,
    def: 3,
    phase: 0,
    theme: { color: "#00ffff", shape: "star", spawnFreq: 200, hitFreq: 480 },
    mercy: { type: "counts", counts: { "관찰": 2, "칭찬": 2 } },
    patterns: [
      function patternBurst() {
        const s = difficultyScale()
        beep(200, 0.05)
        for (let i = 0; i < Math.round(3 * (0.7 + s * 0.3)); i++) {
          const cx = rand(80, canvas.width - 80)
          const cy = rand(60, canvas.height - 60)
          const n = Math.round(14 * (0.7 + s * 0.3))
          for (let j = 0; j < n; j++) {
            const a = (j / n) * Math.PI * 2
            spawnBullet(cx, cy, Math.cos(a) * 3 * s, Math.sin(a) * 3 * s, 4)
          }
        }
      }
    ]
  }

  state.bosses = [boss1, boss2, boss3]
}

function populateBossSelect() {
  ui.bossSelect.innerHTML = ""
  state.bosses.forEach((b, i) => {
    const opt = document.createElement("option")
    opt.value = String(i)
    opt.textContent = b.name
    ui.bossSelect.appendChild(opt)
  })
  ui.bossSelect.value = String(state.bossIndex)
}

function spawnBullet(x, y, vx, vy, r) {
  const b = state.bosses[state.bossIndex]
  const color = b.theme ? b.theme.color : "#ffffff"
  const shape = b.theme ? b.theme.shape : "circle"
  state.bullets.push({ x, y, vx, vy, r, color, shape })
}

function resetBattle() {
  state.bullets = []
  playerSoul.x = canvas.width / 2
  playerSoul.y = canvas.height / 2
  playerSoul.hitCooldown = 0
}

function startMenuTurn() {
  state.turn = "menu"
  state.inBossPhase = false
  clearText()
  setMenuSelection(0)
  ui.menuButtons.forEach(btn => btn.classList.remove("hidden"))
  hideAttackOverlay()

  ui.menuButtons.forEach(btn => btn.classList.remove("hidden"))
}

function startBossTurn() {
  state.turn = "boss"
  state.inBossPhase = true
  state.time = 0
  state.nextPatternAt = 0.5
  resetBattle()
  clearText()
  hideAttackOverlay()
}

function endBossTurn() {
  state.inBossPhase = false
  state.bullets = []
  startMenuTurn()
}

function applyDamageToBoss(base) {
  const b = state.bosses[state.bossIndex]
  const dmg = Math.max(1, Math.floor(base + state.player.atk - b.def))
  b.hp = Math.max(0, b.hp - dmg)
  updateStats()
  if (b.hp === 0) onBossDefeated()
}

function onBossDefeated() {
  setText("보스를 쓰러뜨렸다.")
  state.mercyAvailable = false
  state.actCount = 0
  state.actHistory = []
  state.bossIndex = Math.min(state.bossIndex + 1, 2)
  if (state.player.lv < 20) state.player.lv += 1
  state.player.maxHp = 20 + (state.player.lv - 1) * 2
  state.player.hp = state.player.maxHp
  if (state.bossIndex < state.bosses.length) {
    const b = state.bosses[state.bossIndex]
    updateStats()
    setTimeout(() => { setText(`${b.name}와 대치했다.`); startMenuTurn() }, 1200)
  } else {
    setText("모든 보스를 쓰러뜨렸다.")
  }
  save()
}

function doFight() {
  state.turn = "attack"
  ui.attackOverlay.classList.remove("hidden")
  let dir = 1
  let pos = 0
  const bar = document.querySelector(".attack-bar")
  const w = bar.clientWidth
  const cursor = ui.attackCursor
  const zone = document.querySelector(".attack-zone")
  let running = true
  let finished = false
  function tick() {
    if (!running) return
    pos += dir * 4
    if (pos < 0) { pos = 0; dir = 1 }
    if (pos > w - 6) { pos = w - 6; dir = -1 }
    cursor.style.left = pos + "px"
    requestAnimationFrame(tick)
  }
  tick()
  function finish() {
    if (finished) return
    finished = true
    running = false
    const zoneLeft = zone.offsetLeft
    const zoneWidth = zone.offsetWidth
    const cursorCenter = pos + 3
    const zoneCenter = zoneLeft + zoneWidth / 2
    const dist = Math.abs(zoneCenter - cursorCenter)
    const score = Math.max(0, 1 - dist / (zoneWidth / 2))
    ui.attackOverlay.classList.add("hidden")
    applyDamageToBoss(Math.floor(10 + score * 16))
    if (state.bosses[state.bossIndex].hp > 0) startBossTurn()
    else startMenuTurn()
    if (state.attackKeyHandler) window.removeEventListener("keydown", state.attackKeyHandler)
    state.attackKeyHandler = null
    ui.attackOverlay.onclick = null
  }
  ui.attackConfirm.onclick = finish
  function onKey(e) {
    if (e.key === "Enter" || e.key === " ") finish()
  }
  state.attackKeyHandler = onKey
  window.addEventListener("keydown", state.attackKeyHandler)
  ui.attackOverlay.onclick = () => finish()
}

function hideAttackOverlay() {
  ui.attackOverlay.classList.add("hidden")
  ui.attackConfirm.onclick = null
  if (state.attackKeyHandler) {
    window.removeEventListener("keydown", state.attackKeyHandler)
    state.attackKeyHandler = null
  }
}

function buildSubMenu(title, options, onPick) {
  ui.subTitle.textContent = title
  ui.subOptions.innerHTML = ""
  options.forEach((opt, idx) => {
    const b = document.createElement("button")
    b.textContent = typeof opt === "string" ? opt : opt.name
    b.onclick = () => { b.classList.add("hidden"); onPick(opt, idx) }
    ui.subOptions.appendChild(b)
  })
  ui.subMenu.classList.remove("hidden")
}

function closeSubMenu() { ui.subMenu.classList.add("hidden") }

function doAct() {
  const options = ["관찰", "칭찬", "도발"]
  buildSubMenu("행동", options, (opt) => {
    if (opt === "관찰") {
      const b = state.bosses[state.bossIndex]
      setText(`${b.name}의 공격은 ${b.atk}, 방어는 ${b.def}로 보인다.`)
    } else if (opt === "칭찬") {
      setText("적이 마음이 누그러졌다.")
    } else if (opt === "도발") {
      setText("적이 화를 냈다.")
    }
    state.actHistory.push(opt)
    updateMercy()
    closeSubMenu()
    startBossTurn()
  })
  ui.subBack.onclick = () => { closeSubMenu(); startMenuTurn() }
}

function doItem() {
  if (state.player.items.length === 0) { setText("아이템이 없다."); return }
  buildSubMenu("아이템", state.player.items, (it, idx) => {
    if (it.type === "heal") {
      state.player.hp = clamp(state.player.hp + (it.heal || 0), 0, state.player.maxHp)
      setText(`${it.name}을 사용했다.`)
      updateStats()
    } else if (it.type === "buff_def") {
      state.player.tempDefTime = it.duration || 8
      state.player.tempDefValue = it.value || 2
      setText(`${it.name}으로 방어가 상승했다.`)
    } else if (it.type === "shield") {
      state.player.shieldTime = it.duration || 3
      setText(`${it.name}으로 일시적 보호를 받는다.`)
    }
    state.player.items.splice(idx, 1)
    closeSubMenu()
    startBossTurn()
  })
  ui.subBack.onclick = () => { closeSubMenu(); startMenuTurn() }
  setSubmenuSelection(0)
}

function doMercy() {
  const options = ["자비", "도망"]
  buildSubMenu("자비", options, (opt) => {
    if (opt === "자비") {
      if (state.mercyAvailable) {
        setText("적을 살려주었다.")
        onBossDefeated()
      } else {
        setText("아직 자비를 베풀 수 없다.")
        startBossTurn()
      }
    } else if (opt === "도망") {
      const b = state.bosses[state.bossIndex]
      b.hp = b.maxHp
      updateStats()
      setText("도망쳤다.")
      state.actHistory = []
      closeSubMenu()
      startMenuTurn()
    }
  })
  ui.subBack.onclick = () => { closeSubMenu(); startMenuTurn() }
  setSubmenuSelection(0)
}

function updateMercy() {
  const b = state.bosses[state.bossIndex]
  const rule = b.mercy
  if (!rule) { state.mercyAvailable = false; return }
  if (rule.type === "counts") {
    const counts = {}
    for (const a of state.actHistory || []) counts[a] = (counts[a] || 0) + 1
    let ok = true
    for (const k of Object.keys(rule.counts)) {
      if ((counts[k] || 0) < rule.counts[k]) { ok = false; break }
    }
    state.mercyAvailable = ok
  } else if (rule.type === "sequence") {
    if (rule.progress == null) rule.progress = 0
    const need = rule.seq[rule.progress]
    const last = state.actHistory[state.actHistory.length - 1]
    if (last === need) rule.progress += 1
    state.mercyAvailable = rule.progress >= rule.seq.length
  } else {
    state.mercyAvailable = false
  }
}

ui.menuButtons.forEach(b => {
  b.onclick = () => {
    if (state.turn !== "menu") return
    const a = b.dataset.action
    b.classList.add("hidden")
    if (a === "fight") doFight()
    else if (a === "act") doAct()
    else if (a === "item") doItem()
    else if (a === "mercy") doMercy()
  }
})

function setMenuSelection(i) {
  const n = ui.menuButtons.length
  state.menuIndex = ((i % n) + n) % n
  ui.menuButtons.forEach((btn, idx) => btn.classList.toggle("selected", idx === state.menuIndex))
}

function setSubmenuSelection(i) {
  const choices = Array.from(ui.subOptions.children)
  const list = [...choices, ui.subBack]
  const n = list.length
  state.subIndex = ((i % n) + n) % n
  list.forEach((btn, idx) => btn.classList.toggle("selected", idx === state.subIndex))
}

const keys = {}
window.addEventListener("keydown", e => { keys[e.key] = true })
window.addEventListener("keyup", e => { keys[e.key] = false })

window.addEventListener("keydown", e => {
  if (state.turn !== "menu") return
  const subOpen = !ui.subMenu.classList.contains("hidden")
  if (!subOpen) {
    if (e.key === "ArrowLeft") setMenuSelection(state.menuIndex - 1)
    else if (e.key === "ArrowRight") setMenuSelection(state.menuIndex + 1)
    else if (e.key === "Enter") ui.menuButtons[state.menuIndex].click()
  } else {
    const choices = Array.from(ui.subOptions.children)
    const list = [...choices, ui.subBack]
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") setSubmenuSelection(state.subIndex - 1)
    else if (e.key === "ArrowRight" || e.key === "ArrowDown") setSubmenuSelection(state.subIndex + 1)
    else if (e.key === "Enter") list[state.subIndex].click()
    else if (e.key === "Escape") ui.subBack.click()
  }
})

window.addEventListener("keydown", e => {
  if (state.turn === "over" && (e.key === "r" || e.key === "R")) restartFromSave()
})

function restartFromSave() {
  const s = localStorage.getItem("ut-mini")
  if (s) {
    try { const d = JSON.parse(s); state.player = d.player; state.bossIndex = d.bossIndex || 0 } catch {}
  } else {
    state.player = { lv: 1, hp: 20, maxHp: 20, atk: 5, def: 0, tempDefTime: 0, tempDefValue: 0, shieldTime: 0, items: [
      { name: "몬스터 캔디", type: "heal", heal: 10 },
      { name: "버터스카치 파이", type: "heal", heal: 34 }
    ] }
    state.bossIndex = 0
  }
  defineBosses()
  updateStats()
  state.shards = []
  setText(`${state.bosses[state.bossIndex].name}와 대치했다.`)
  startMenuTurn()
}

function update(dt) {
  state.time += dt
  if (state.player.tempDefTime > 0) state.player.tempDefTime = Math.max(0, state.player.tempDefTime - dt)
  if (state.player.shieldTime > 0) state.player.shieldTime = Math.max(0, state.player.shieldTime - dt)
  if (state.turn === "over" && state.shards) {
    for (const s of state.shards) { s.x += s.vx; s.y += s.vy; s.life -= dt }
  }
  if (state.inBossPhase) {
    const b = state.bosses[state.bossIndex]
    if (state.time >= (state.nextPatternAt || 0)) {
      const p = b.patterns[b.phase % b.patterns.length]
      p()
      b.phase += 1
      const scale = difficultyScale()
      state.nextPatternAt = (state.nextPatternAt || 0) + Math.max(0.6, 1.2 - 0.2 * scale)
    }
    movePlayer(dt)
    moveBullets(dt)
    checkHits()
    if (state.time > 7) endBossTurn()
  }
  renderStatus()
  if (state.turn !== "attack") hideAttackOverlay()
}

function movePlayer(dt) {
  let dx = 0, dy = 0
  if (keys["ArrowLeft"]) dx -= 1
  if (keys["ArrowRight"]) dx += 1
  if (keys["ArrowUp"]) dy -= 1
  if (keys["ArrowDown"]) dy += 1
  const s = playerSoul.speed
  playerSoul.x = clamp(playerSoul.x + dx * s, 12, canvas.width - 12)
  playerSoul.y = clamp(playerSoul.y + dy * s, 12, canvas.height - 12)
  if (playerSoul.hitCooldown > 0) playerSoul.hitCooldown -= dt
}

function moveBullets(dt) {
  for (const bl of state.bullets) {
    bl.x += bl.vx
    bl.y += bl.vy
  }
  state.bullets = state.bullets.filter(b => b.x > -20 && b.x < canvas.width + 20 && b.y > -20 && b.y < canvas.height + 20)
}

function hitTestCircleRect(cx, cy, r, rx, ry, rw, rh) {
  const x = clamp(cx, rx, rx + rw)
  const y = clamp(cy, ry, ry + rh)
  const dx = cx - x
  const dy = cy - y
  return dx * dx + dy * dy <= r * r
}

function checkHits() {
  if (playerSoul.hitCooldown > 0) return
  if (state.invincible) return
  const rx = playerSoul.x - playerSoul.size / 2
  const ry = playerSoul.y - playerSoul.size / 2
  const rw = playerSoul.size
  const rh = playerSoul.size
  for (const bl of state.bullets) {
    if (hitTestCircleRect(bl.x, bl.y, bl.r, rx, ry, rw, rh)) {
      if (state.player.shieldTime > 0) { playerSoul.hitCooldown = 0.15; break }
      const bossAtk = Math.round(state.bosses[state.bossIndex].atk * difficultyScale())
      const dmg = Math.max(1, bossAtk - playerDef())
      state.player.hp = Math.max(0, state.player.hp - dmg)
      updateStats()
      const hitFreq = state.bosses[state.bossIndex]?.theme?.hitFreq || 480
      beep(hitFreq, 0.04, 0.05)
      playerSoul.hitCooldown = 0.3
      if (state.player.hp === 0) {
        state.turn = "over"
        state.inBossPhase = false
        state.bullets = []
        hideAttackOverlay()
        createShatter()
        setText("GAME OVER - R로 재시작")
      }
      break
    }
  }
}

function createShatter() {
  state.shards = []
  const count = 24
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2
    const spd = 1.5 + Math.random() * 2.5
    state.shards.push({ x: playerSoul.x, y: playerSoul.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 3 + Math.random() * 2, life: 2 })
  }
}

function drawHeart(x, y, size, color) {
  ctx.save()
  ctx.translate(x, y)
  const s = size / 20
  ctx.scale(s, s)
  ctx.beginPath()
  ctx.moveTo(0, 5)
  ctx.bezierCurveTo(0, -5, -10, -5, -10, 5)
  ctx.bezierCurveTo(-10, 12, -5, 15, 0, 20)
  ctx.bezierCurveTo(5, 15, 10, 12, 10, 5)
  ctx.bezierCurveTo(10, -5, 0, -5, 0, 5)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (state.turn !== "over") {
    drawHeart(playerSoul.x, playerSoul.y, playerSoul.size + 6, state.player.shieldTime > 0 ? "#00ffff" : "#ff0000")
  }
  ctx.fillStyle = "#ffffff"
  ctx.shadowColor = "#ffffff"
  ctx.shadowBlur = 8
  for (const bl of state.bullets) {
    ctx.fillStyle = bl.color || "#ffffff"
    if (bl.shape === "diamond") {
      ctx.save()
      ctx.translate(bl.x, bl.y)
      ctx.rotate(Math.PI / 4)
      ctx.fillRect(-bl.r, -bl.r, bl.r * 2, bl.r * 2)
      ctx.restore()
    } else if (bl.shape === "star") {
      ctx.save()
      ctx.translate(bl.x, bl.y)
      const spikes = 5
      const outer = bl.r
      const inner = bl.r * 0.5
      let rot = Math.PI / 2 * 3
      let x = 0; let y = 0
      ctx.beginPath()
      ctx.moveTo(0, -outer)
      for (let i = 0; i < spikes; i++) {
        x = Math.cos(rot) * outer
        y = Math.sin(rot) * outer
        ctx.lineTo(x, y)
        rot += Math.PI / spikes
        x = Math.cos(rot) * inner
        y = Math.sin(rot) * inner
        ctx.lineTo(x, y)
        rot += Math.PI / spikes
      }
      ctx.lineTo(0, -outer)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    } else {
      ctx.beginPath()
      ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  if (state.turn === "over" && state.shards) {
    ctx.shadowBlur = 0
    for (const s of state.shards) {
      ctx.fillStyle = "#ff0000"
      ctx.fillRect(s.x - s.r / 2, s.y - s.r / 2, s.r, s.r)
    }
    ctx.fillStyle = "#ffffff"
    ctx.font = "24px 'Press Start 2P', monospace"
    ctx.textAlign = "center"
    ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2)
  }
  ctx.shadowBlur = 0
}

function renderStatus() {
  const bar = document.getElementById("statusBar")
  const items = []
  if (state.player.tempDefTime > 0) items.push(`DEF +${state.player.tempDefValue} (${state.player.tempDefTime.toFixed(1)}s)`) 
  if (state.player.shieldTime > 0) items.push(`Shield (${state.player.shieldTime.toFixed(1)}s)`) 
  bar.innerHTML = items.map(t => `<span class="status-pill">${t}</span>`).join("")
}

let last = performance.now()
function loop(t) {
  const dt = Math.min(0.033, (t - last) / 1000)
  last = t
  update(dt)
  draw()
  requestAnimationFrame(loop)
}

function init() {
  load()
  defineBosses()
  populateBossSelect()
  if (ui.lvInput) ui.lvInput.value = String(state.player.lv)
  if (ui.invincibleToggle) ui.invincibleToggle.checked = !!state.invincible
  ui.lvInput.onchange = () => {
    const v = clamp(parseInt(ui.lvInput.value || "1", 10) || 1, 1, 20)
    state.player.lv = v
    state.player.maxHp = 20 + (state.player.lv - 1) * 2
    state.player.hp = Math.min(state.player.hp, state.player.maxHp)
    updateStats(); save()
  }
  ui.bossSelect.onchange = () => {
    state.bossIndex = parseInt(ui.bossSelect.value, 10) || 0
    const b = state.bosses[state.bossIndex]
    b.hp = b.maxHp
    updateStats(); save()
  }
  ui.invincibleToggle.onchange = () => { state.invincible = ui.invincibleToggle.checked; save() }
  updateStats()
  setText(`${state.bosses[state.bossIndex].name}와 대치했다.`)
  startMenuTurn()
  requestAnimationFrame(loop)
}

init()
