<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  Columns2,
  Download,
  Grid2X2,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Maximize,
  Minimize,
  Minus,
  Moon,
  Orbit,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ScanLine,
  ScanSearch,
  Sun,
  X,
} from '@lucide/vue'
import { cars, paints, stockPaint } from '../game/catalog'
import { Showroom, finishes } from './stage'
import { views, studies, closeup } from './views'
import { useOrbit } from './orbit'
import { wheelColors } from './livery'

const props = defineProps<{ references: Record<string, string> }>()
const locate = () =>
  Math.max(
    0,
    cars.findIndex(c => c.code === location.hash.slice(1).toUpperCase())
  )
const model = ref(locate())
const car = computed(() => cars[model.value])
const reference = computed(() => props.references[car.value.code])
const body = ref<HTMLCanvasElement>()
const board = ref<HTMLCanvasElement>()
const rail = ref<HTMLElement>()
const scene = ref<HTMLElement>()
const { view, selected, moved, turning, dragging, choose, zoom, events, wheel, setHeight } = useOrbit(body)
// Studio-only overrides survive a vehicle change, never a game save.
const closeupKeys = ['7', '8', '9', 'L', 'W', 'J']
const detailViews = computed(() => studies(model.value))
const detail = computed(() => view.value.study)
const cameraName = computed(() =>
  moved.value
    ? '自由视角'
    : detail.value === undefined
      ? views[selected.value].label
      : detailViews.value[detail.value][0]
)
const jobs = ref(cars.map(car => stockPaint(car)))
const job = computed(() => jobs.value[model.value])
const modes = ['展台渲染', '灰模', '斑马纹']
const inspection = ref(0)
const night = ref(false),
  lamps = ref(true),
  comparison = ref(false),
  overview = ref(false)
const focus = ref(false),
  busy = ref(true),
  error = ref('')
const panel = ref<'paint' | 'save' | null>(null)
let stage: Showroom | undefined, observer: ResizeObserver | undefined
let handle = 0,
  previous = 0,
  ready = false,
  active = true,
  needsSheet = true
let sizeX = 0,
  sizeY = 0
let contactSheet: HTMLCanvasElement | undefined

function request() {
  if (!handle && ready && active) handle = requestAnimationFrame(draw)
}
function fitted() {
  const hero = overview.value ? scene.value! : body.value!
  const aspect = hero.clientWidth / Math.max(1, hero.clientHeight)
  const portrait = aspect < 1
  const tilt = Math.max(0, Math.min(1, (view.value.elevation - 17) / 46))
  const heightLimit = Math.min(0.912, Math.max(0.727, 1 - 70 / Math.max(1, hero.clientHeight)))
  const normal = Math.min(heightLimit, 0.912 - 0.109 * tilt)
  const padding = focus.value ? 0.988 : comparison.value ? 1 : portrait ? 0.986 : normal
  return { ...view.value, zoom: view.value.zoom * padding, design: comparison.value ? selected.value : undefined }
}
// A large canvas scaled directly to a small phone viewport aliases thin
// spokes and decals. Average adjacent texels at each halving first.
function drawBoard(source: HTMLCanvasElement, tile: HTMLCanvasElement) {
  const span = Math.min(source.width, Math.max(1, Math.round(tile.clientWidth * devicePixelRatio)))
  let input = source
  while (input.width > span * 2) {
    const half = document.createElement('canvas')
    half.width = half.height = Math.round(input.width / 2)
    half.getContext('2d', { alpha: false })!.drawImage(input, 0, 0, half.width, half.height)
    input = half
  }
  tile.width = tile.height = span
  const ctx = tile.getContext('2d', { alpha: false, willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(input, 0, 0, span, span)
}
function draw(now: number) {
  handle = 0
  if (!stage || !body.value || !scene.value) return
  try {
    const { clientWidth: w, clientHeight: h } = overview.value ? scene.value : body.value
    if (!w || !h) return
    // Use the full sampling budget only when the camera is at rest.
    const moving = turning.value || dragging.value
    const ratio = moving
      ? Math.min(1.12, Math.sqrt(1620000 / (w * h)))
      : Math.min(2, Math.max(1.68, devicePixelRatio), Math.sqrt(5220000 / (w * h)))
    const width = Math.max(1, Math.round(w * ratio)),
      height = Math.max(1, Math.round(h * ratio))
    if (sizeX !== width || sizeY !== height) {
      stage.resize(width, height)
      sizeX = width
      sizeY = height
    }
    stage.select(model.value, job.value)
    stage.lights(night.value, lamps.value)
    stage.inspect(inspection.value)
    if (overview.value && board.value) {
      const tile = board.value
      if (needsSheet || !contactSheet) {
        contactSheet = stage.sheet(fitted(), 912)
        needsSheet = false
      }
      drawBoard(contactSheet, tile)
    } else {
      if (turning.value) {
        view.value.yaw = (view.value.yaw + Math.min(55, now - previous) * 0.012) % 360
        previous = now
        moved.value = true
        request()
      }
      setHeight(stage.render(fitted()))
    }
    busy.value = false
  } catch (e) {
    failed(e)
  }
}
function failed(e: unknown) {
  console.error(e)
  turning.value = false
  busy.value = false
  error.value = '展台需要 WebGL 2。请启用浏览器硬件加速后重新打开。'
}
function lightMode() {
  night.value = !night.value
  dismissSave()
}
function inspect() {
  panel.value = null
  inspection.value = (inspection.value + 1) % modes.length
}
function materialPanel() {
  inspection.value = 0
  panel.value = panel.value === 'paint' ? null : 'paint'
}
function restoreFactory() {
  jobs.value[model.value] = stockPaint(car.value)
  lamps.value = true
  night.value = false
}
function dismissSave() {
  if (panel.value === 'save') panel.value = null
}
function select(i: number) {
  dismissSave()
  if (i === model.value) return
  model.value = i
  if (!reference.value) comparison.value = false
  if (detail.value !== undefined) magnify(detail.value)
  else {
    view.value.x = view.value.y = 0
    view.value.zoom = 1
  }
  if (location.hash !== '#' + cars[i].code) location.hash = cars[i].code
  revealCar()
  busy.value = true
}
function revealCar() {
  const strip = rail.value,
    button = strip?.querySelectorAll('button')[model.value]
  if (strip && button && strip.clientWidth > 0) {
    if (
      button.offsetLeft < strip.scrollLeft ||
      button.offsetLeft + button.offsetWidth > strip.scrollLeft + strip.clientWidth
    )
      strip.scrollLeft = button.offsetLeft - (strip.clientWidth - button.offsetWidth) * 0.5
  }
}
function camera(i: number) {
  dismissSave()
  overview.value = false
  choose(i)
}
function magnify(i: number) {
  dismissSave()
  overview.value = comparison.value = false
  turning.value = moved.value = false
  view.value = closeup(model.value, i)
}
function compare() {
  if (!reference.value) return
  panel.value = null
  comparison.value = !comparison.value
  if (comparison.value) choose(selected.value)
}
function sheets() {
  panel.value = null
  turning.value = false
  if (detail.value !== undefined) choose(selected.value)
  overview.value = !overview.value
  if (overview.value) busy.value = needsSheet
}
function rotate() {
  if (overview.value) return
  if (view.value.elevation > 68 && detail.value === undefined) choose(0)
  turning.value = !turning.value
  previous = performance.now()
  request()
}
function reset() {
  dismissSave()
  if (detail.value !== undefined) choose(selected.value)
  else if (moved.value || view.value.zoom !== 1 || turning.value) choose(selected.value)
  else choose(0)
}
function key(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
  if (e.key === 'Escape') {
    if (panel.value) panel.value = null
    else if (focus.value) focus.value = false
    else if (overview.value) overview.value = false
    else if (comparison.value) comparison.value = false
    else reset()
    return
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
    select((model.value + cars.length + (e.key === 'ArrowRight' ? 1 : -1)) % cars.length)
  else if (/^[1-6]$/.test(e.key)) camera(Number(e.key) - 1)
  else if (closeupKeys.includes(e.key.toUpperCase())) magnify(closeupKeys.indexOf(e.key.toUpperCase()))
  else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) rotate()
  else if (e.key.toLowerCase() === 'r') reset()
  else if (e.key.toLowerCase() === 'c') compare()
  else if (e.key.toLowerCase() === 'g') sheets()
  else if (e.key.toLowerCase() === 'z') inspect()
  else if (e.key.toLowerCase() === 'f') focus.value = !focus.value
  else if (!overview.value && (e.key === '+' || e.key === '=')) zoom(1.25)
  else if (!overview.value && e.key === '-') zoom(0.8)
  else return
  e.preventDefault()
}
function tile(e: MouseEvent) {
  const bounds = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const col = Math.min(1, Math.floor(((e.clientX - bounds.left) / bounds.width) * 2))
  const row = Math.floor(((e.clientY - bounds.top) / bounds.height) * 3)
  camera(Math.max(0, Math.min(5, col + row * 2)))
}
function save(sheet: boolean) {
  if (!stage || busy.value) return
  panel.value = null
  turning.value = false
  let out: HTMLCanvasElement
  try {
    out = sheet ? stage.sheet(fitted()) : stage.photo(fitted())
  } catch (e) {
    failed(e)
    return
  }
  const name = car.value.code + '-' + (sheet ? '六视图' : cameraName.value)
  const suffix = inspection.value ? '-' + modes[inspection.value] : ''
  out.toBlob(blob => {
    if (!blob) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name + suffix + '.png'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  })
}
function hash() {
  select(locate())
}
watch(
  [model, job, night, lamps, inspection],
  () => {
    needsSheet = true
    request()
  },
  { deep: true }
)
watch(
  focus,
  () => {
    panel.value = null
    revealCar()
  },
  { flush: 'post' }
)
watch([view, overview, comparison, focus, dragging, turning], request, { deep: true, flush: 'post' })
onMounted(async () => {
  try {
    window.addEventListener('keydown', key)
    window.addEventListener('hashchange', hash)
    await Promise.all(
      ['italic 900 32px "Exo 2"', '900 48px "Exo 2"', '900 60px "Barlow Condensed"'].map(font =>
        document.fonts.load(font)
      )
    )
    await nextTick()
    if (!active) return
    stage = new Showroom(body.value!)
    revealCar()
    observer = new ResizeObserver(() => {
      request()
      revealCar()
    })
    observer.observe(scene.value!)
    observer.observe(body.value!)
    ready = true
    request()
  } catch (e) {
    failed(e)
  }
})
onBeforeUnmount(() => {
  active = false
  cancelAnimationFrame(handle)
  observer?.disconnect()
  window.removeEventListener('keydown', key)
  window.removeEventListener('hashchange', hash)
  contactSheet = undefined
  stage?.dispose()
})
</script>

<template>
  <div class="studio" :class="{ night, focus, comparison, overview }" @pointerdown.self="panel = null">
    <header v-show="!focus">
      <div class="brand">
        <svg viewBox="0 0 46 30" aria-hidden="true">
          <path fill="currentColor" d="M9 2H21L27 17 32 2H40L31 28H20L14 13 9 28H0Z" />
          <path fill="#e54126" d="M36 28 43 8H46L39 28Z" />
        </svg>
        <b>NIGHTRUSH</b>
        <span>车辆展台</span>
      </div>
      <nav aria-label="展台模式">
        <button v-if="reference" :aria-pressed="comparison" title="参考图对照 · C" @click="compare">
          <Columns2 />
          对照
        </button>
        <button :aria-pressed="overview" title="六视图总览 · G" @click="sheets">
          <Grid2X2 />
          六视图
        </button>
        <button
          class="export"
          :disabled="busy || !!error"
          :aria-expanded="panel === 'save'"
          aria-label="导出图片"
          title="导出图片"
          @click="panel = panel === 'save' ? null : 'save'"
        >
          <Download />
          <span>导出</span>
        </button>
      </nav>
    </header>
    <div class="workspace" :class="{ editing: panel === 'paint' }">
      <main @pointerdown="dismissSave">
        <div class="identifier" v-if="!focus && !comparison && !overview && detail === undefined">
          <div class="serial">
            <i></i>
            {{ String(model + 1).padStart(2, '0') }}
            <span>/ 09</span>
          </div>
          <h1>
            {{ car.make }}
            <em>{{ car.code }}</em>
          </h1>
          <div class="caption">
            <strong>{{ car.name }}</strong>
            <span>{{ car.class }}</span>
            <span>{{ car.drive }}</span>
          </div>
        </div>
        <div v-if="(overview || comparison) && !focus" class="name">
          <b>{{ car.make }} {{ car.code }}</b>
          {{ car.name }}
        </div>
        <div class="tools" @pointerdown.stop>
          <button
            :title="focus ? '退出全屏预览 · Esc' : '沉浸预览 · F'"
            aria-label="沉浸预览"
            :aria-pressed="focus"
            @click="focus = !focus"
          >
            <Minimize v-if="focus" />
            <Maximize v-else />
          </button>
          <template v-if="!focus">
            <button
              :aria-pressed="night"
              :title="night ? '切换浅色影棚' : '切换深色影棚'"
              aria-label="深色影棚"
              @click="lightMode"
            >
              <Moon v-if="night" />
              <Sun v-else />
            </button>
            <button
              :aria-pressed="panel === 'paint'"
              title="材质与涂装"
              aria-label="材质与涂装"
              @click="materialPanel"
            >
              <Palette />
            </button>
            <button
              :title="'切换到' + modes[(inspection + 1) % modes.length] + ' · Z'"
              aria-label="检查曲面"
              :aria-pressed="!!inspection"
              @click="inspect"
            >
              <ScanLine />
            </button>
          </template>
        </div>
        <div class="viewer">
          <div class="reference" v-if="comparison && reference">
            <span class="tag">参考图</span>
            <div
              class="drawing"
              :class="{ sheet: overview }"
              :style="{
                backgroundImage: 'url(' + reference + ')',
                backgroundPosition: overview
                  ? 'center'
                  : (selected % 2) * 100 + '% ' + Math.floor(selected / 2) * 50 + '%',
              }"
              role="img"
              :aria-label="car.name + '参考图'"
              @click="overview && tile($event)"
            ></div>
          </div>
          <div class="scene" :class="{ study: detail !== undefined }" ref="scene">
            <span
              class="tag"
              v-if="comparison || ((inspection || detail !== undefined) && !focus)"
              aria-live="polite"
            >
              {{
                detail !== undefined
                  ? car.code + ' · ' + detailViews[detail][0] + (inspection ? ' · ' + modes[inspection] : '')
                  : modes[inspection]
              }}
            </span>
            <canvas
              ref="body"
              v-show="!overview"
              :aria-label="car.name + '三维模型'"
              v-on="events"
              @wheel.prevent="wheel"
              @dblclick="reset"
              @contextmenu.prevent
            />
            <canvas ref="board" class="sheet" v-show="overview" aria-label="展台六视图" @click="tile" />
            <div v-if="error" class="error">{{ error }}</div>
            <div v-else-if="busy" class="busy" role="status">正在渲染 {{ car.code }}</div>
          </div>
        </div>
        <div v-if="!focus" class="controls">
          <div v-if="!overview" class="hint">
            <Orbit />
            <span class="mouse">拖动旋转　滚轮缩放　右键平移</span>
            <span class="touch">拖动旋转　双指缩放</span>
          </div>
          <div v-else class="hint">点击任一视图查看细节</div>
          <div class="views" :class="{ closeups: detail !== undefined }" aria-label="相机视角">
            <template v-if="detail !== undefined">
              <button @click="camera(selected)" title="返回全车 · R" aria-label="返回全车">
                <ArrowLeft />
                全车
              </button>
              <button
                v-for="([caption], i) in detailViews"
                :key="caption"
                :title="caption + ' · ' + closeupKeys[i]"
                :aria-pressed="!moved && detail === i"
                @click="magnify(i)"
              >
                {{ caption }}
              </button>
            </template>
            <template v-else>
              <button
                v-if="!overview"
                class="play"
                :aria-pressed="turning"
                :title="turning ? '暂停转台' : '自动旋转'"
                aria-label="自动旋转"
                @click="rotate"
              >
                <Pause v-if="turning" />
                <Play v-else />
              </button>
              <button
                v-for="(cam, i) in views"
                :key="cam.label"
                :aria-pressed="!overview && !moved && selected === i"
                :title="cam.label + ' · ' + (i + 1)"
                @click="camera(i)"
              >
                {{ cam.label }}
              </button>
              <button
                v-if="!overview && !comparison"
                class="details"
                :title="'局部特写 · ' + closeupKeys.join(' / ')"
                aria-label="局部特写"
                @click="magnify(0)"
              >
                <ScanSearch />
                <span>特写</span>
              </button>
            </template>
          </div>
          <div v-if="!overview" class="mag">
            <button title="缩小" aria-label="缩小" @click="zoom(0.8)"><Minus /></button>
            <button title="还原视角 · R" class="factor" @click="reset">{{ Math.round(view.zoom * 100) }}%</button>
            <button title="放大" aria-label="放大" @click="zoom(1.25)"><Plus /></button>
            <button title="还原视角 · R" aria-label="还原视角" @click="reset"><RotateCcw /></button>
          </div>
          <button v-else class="exit-grid" @click="sheets">返回展台</button>
        </div>
      </main>
      <section v-if="panel === 'paint'" class="settings" aria-label="展台材质">
        <div class="row">
          <b>材质与涂装</b>
          <button @click="panel = null" title="关闭" aria-label="关闭"><X /></button>
        </div>
        <div class="row">
          <span>车漆</span>
          <small>{{ paints[job.paint].name }}</small>
        </div>
        <div class="swatches">
          <button
            v-for="(color, i) in finishes"
            :key="color"
            :title="paints[i].name"
            :aria-label="paints[i].name"
            :aria-pressed="job.paint === i"
            :style="{ '--paint': color }"
            @click="job.paint = i"
          ></button>
        </div>
        <div class="row">
          <span>{{ model === 8 ? '升力舱' : '轮圈' }}</span>
          <div class="swatches">
            <button
              v-for="(c, i) in wheelColors"
              :key="c"
              :aria-pressed="job.wheels === i"
              :style="{ '--paint': c }"
              :aria-label="['枪灰', '亮银', '古铜', '曜黑'][i]"
              @click="job.wheels = i"
            ></button>
          </div>
        </div>
        <div class="row">
          <span>
            <Layers />
            拉花
          </span>
          <div class="chips">
            <button
              v-for="(label, i) in ['无', '原厂', '条纹']"
              :key="i"
              :aria-pressed="job.decals === i"
              @click="job.decals = i"
            >
              {{ label }}
            </button>
          </div>
        </div>
        <div class="row">
          <span>
            <Lightbulb />
            车灯
          </span>
          <button class="switch" aria-label="点亮车灯" :aria-pressed="lamps" @click="lamps = !lamps"></button>
        </div>
        <button class="restore" @click="restoreFactory">
          <RotateCcw />
          恢复原厂展示
        </button>
      </section>
    </div>
    <div v-if="panel === 'save'" class="pop save">
      <button :disabled="overview" @click="save(false)">
        <ImageIcon />
        当前视角
        <small>2560 PX</small>
      </button>
      <button @click="save(true)">
        <Grid2X2 />
        六视图
        <small>2400 PX</small>
      </button>
    </div>
    <footer v-show="!focus" ref="rail" aria-label="选择车型" @pointerdown="dismissSave">
      <button
        v-for="(vehicle, i) in cars"
        :key="vehicle.code"
        :aria-label="vehicle.code + ' ' + vehicle.name"
        :aria-pressed="model === i"
        @click="select(i)"
      >
        <span
          class="mini"
          :style="{ backgroundPosition: (i % 3) * 50 + '% ' + Math.floor(i / 3) * 50 + '%' }"
        ></span>
        <span class="model">
          <b>{{ vehicle.code }}</b>
          {{ vehicle.name }}
        </span>
      </button>
    </footer>
  </div>
</template>
