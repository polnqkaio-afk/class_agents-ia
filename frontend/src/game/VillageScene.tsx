import { useEffect, useState } from "react"
import type { CSSProperties } from "react"
import idleAnimationSource from "../../../rpg-idle.json"
import type { VillageMap, MapLocation, NpcState } from "./api"

interface VillageSceneProps {
  map: VillageMap
  npcs: NpcState[]
  time: string
}

interface RunAnimationFrame {
  bob: number
  step: number
  arm: number
  effect: number
}

interface CharacterAnimation {
  animation: "idle" | "run"
  fps: number
  loop: boolean
  frames: RunAnimationFrame[]
}

function isCharacterAnimation(
  value: unknown,
  expectedAnimation: CharacterAnimation["animation"],
): value is CharacterAnimation {
  if (typeof value !== "object" || value === null) return false
  const animation = value as Record<string, unknown>
  if (
    animation.animation !== expectedAnimation ||
    typeof animation.fps !== "number" ||
    !Number.isFinite(animation.fps) ||
    animation.fps <= 0 ||
    typeof animation.loop !== "boolean" ||
    !Array.isArray(animation.frames) ||
    animation.frames.length === 0
  ) {
    return false
  }

  return animation.frames.every((frame: unknown) => {
    if (typeof frame !== "object" || frame === null) return false
    const pose = frame as Record<string, unknown>
    return ["bob", "step", "arm", "effect"].every(
      (key) => typeof pose[key] === "number" && Number.isFinite(pose[key]),
    )
  })
}

function getAnimationStyles(animation: CharacterAnimation): string {
  const duration = animation.frames.length / animation.fps
  const finalFrame = animation.frames[0]
  const animationName = animation.animation

  return `
    @keyframes villager-${animationName}-body {
      ${animation.frames.map((frame, index) => `${(index / animation.frames.length) * 100}% { transform: translateY(${frame.bob}px); }`).join("")}
      100% { transform: translateY(${finalFrame.bob}px); }
    }
    @keyframes villager-${animationName}-left-leg {
      ${animation.frames.map((frame, index) => `${(index / animation.frames.length) * 100}% { transform: rotate(${frame.step * 6}deg); }`).join("")}
      100% { transform: rotate(${finalFrame.step * 6}deg); }
    }
    @keyframes villager-${animationName}-right-leg {
      ${animation.frames.map((frame, index) => `${(index / animation.frames.length) * 100}% { transform: rotate(${-frame.step * 6}deg); }`).join("")}
      100% { transform: rotate(${-finalFrame.step * 6}deg); }
    }
    @keyframes villager-${animationName}-arm {
      ${animation.frames.map((frame, index) => `${(index / animation.frames.length) * 100}% { transform: rotate(${frame.arm * 12}deg); }`).join("")}
      100% { transform: rotate(${finalFrame.arm * 12}deg); }
    }
    ${animationName === "run" ? `
      .villager--running .villager-sprite__body {
        animation: villager-run-body ${duration}s steps(1, end) var(--npc-motion-delay) ${animation.loop ? "infinite" : "1"};
      }
      .villager--running .villager-sprite__leg--left {
        animation: villager-run-left-leg ${duration}s steps(1, end) var(--npc-motion-delay) ${animation.loop ? "infinite" : "1"};
      }
      .villager--running .villager-sprite__leg--right {
        animation: villager-run-right-leg ${duration}s steps(1, end) var(--npc-motion-delay) ${animation.loop ? "infinite" : "1"};
      }
      .villager--running .villager-sprite__arm--right {
        animation: villager-run-arm ${duration}s steps(1, end) var(--npc-motion-delay) ${animation.loop ? "infinite" : "1"};
      }
    ` : `
      .villager--idle .villager-sprite__body,
      .villager--resting .villager-sprite__body {
        animation: villager-idle-body ${duration}s steps(1, end) var(--npc-motion-delay) ${animation.loop ? "infinite" : "1"};
      }
    `}
  `
}

const palettes = [
  { hair: "#594039", skin: "#e7b58c", clothes: "#4c7a61", accent: "#d3a857" },
  { hair: "#694c35", skin: "#dba77d", clothes: "#6385a0", accent: "#e2c36c" },
  { hair: "#493733", skin: "#edc396", clothes: "#b76a4f", accent: "#70a37a" },
  { hair: "#ad7444", skin: "#e1ae88", clothes: "#718451", accent: "#d58c64" },
  { hair: "#3d3b50", skin: "#d9a884", clothes: "#8a648c", accent: "#e0b766" },
]

function activityMotion(npc: NpcState): string {
  const normalized = npc.activity.toLocaleLowerCase()
  if (/dorm|descans|repous/.test(normalized)) return "resting"
  if (/convers|almo[cç]|servindo|viajante|pra[cç]a/.test(normalized)) return "talking"
  if (/indo|caminh|trilh|mirante/.test(normalized)) return "running"
  if (/trabalh|cuid|plant|solo|cozinh|consert|desenh|mapa|testando|dispon[ií]vel/.test(normalized)) return "working"
  const signatureMotion: Record<string, string> = {
    claude: "talking",
    liora: "running",
    bento: "working",
    nemi: "working",
    dara: "talking",
  }
  return signatureMotion[npc.id] ?? "idle"
}

function VillagerSprite({ npc, index }: { npc: NpcState; index: number }) {
  const palette = palettes[index % palettes.length]
  const motion = activityMotion(npc)
  const delay = `${index * 130}ms`
  const style = {
    "--npc-motion-delay": delay,
    "--npc-hair": palette.hair,
    "--npc-skin": palette.skin,
    "--npc-clothes": palette.clothes,
    "--npc-accent": palette.accent,
  } as CSSProperties

  return (
    <span className={`villager villager--${motion}`} style={style}>
      <svg className="villager-sprite" viewBox="0 0 24 32" aria-hidden="true" shapeRendering="crispEdges">
        <g className="villager-sprite__body">
          <rect x="7" y="2" width="10" height="2" fill="var(--npc-hair)" />
          <rect x="5" y="4" width="14" height="8" fill="var(--npc-hair)" />
          <rect x="7" y="5" width="10" height="8" fill="var(--npc-skin)" />
          <rect x="8" y="8" width="2" height="2" fill="#382e2c" />
          <rect x="14" y="8" width="2" height="2" fill="#382e2c" />
          <rect x="10" y="11" width="4" height="1" fill="#a86655" />
          <rect x="6" y="13" width="12" height="9" fill="var(--npc-clothes)" />
          <rect x="9" y="13" width="6" height="2" fill="var(--npc-accent)" />
          <rect x="4" y="14" width="3" height="6" fill="var(--npc-skin)" />
          <rect className="villager-sprite__arm villager-sprite__arm--right" x="17" y="14" width="3" height="6" fill="var(--npc-skin)" />
          <rect className="villager-sprite__leg villager-sprite__leg--left" x="7" y="22" width="4" height="6" fill="#514248" />
          <rect className="villager-sprite__leg villager-sprite__leg--right" x="13" y="22" width="4" height="6" fill="#514248" />
          <rect x="6" y="28" width="6" height="2" fill="#59433a" />
          <rect x="12" y="28" width="6" height="2" fill="#59433a" />
        </g>
      </svg>
      <span className="villager-name">{npc.name.split(" ")[0]}</span>
      <span className="villager-activity">{npc.activity}</span>
    </span>
  )
}

function VillageBuilding({ location }: { location: MapLocation }) {
  if (location.type === "farm") {
    return (
      <div className="village-building village-building--farm" aria-hidden="true">
        <span className="farm-row">✿　✿　✿</span>
        <span className="farm-row">♣　♣　♣</span>
        <span className="farm-row">✿　✿　✿</span>
      </div>
    )
  }
  if (location.type === "hotel") {
    return (
      <div className="village-building village-building--hotel" aria-hidden="true">
        <span className="building-roof"><i>▤</i></span>
        <span className="building-wall hotel-wall"><i>▣</i><i>▣</i><i>▣</i></span>
        <span className="building-door" />
      </div>
    )
  }
  return (
    <div className="village-building village-building--house" aria-hidden="true">
      <span className="building-roof" />
      <span className="building-wall"><i>▥</i><i>▥</i></span>
      <span className="building-door" />
    </div>
  )
}

export default function VillageScene({ map, npcs, time }: VillageSceneProps) {
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(null)
  const [runAnimation, setRunAnimation] = useState<CharacterAnimation | null>(null)
  const [animationError, setAnimationError] = useState<string | null>(
    isCharacterAnimation(idleAnimationSource, "idle")
      ? null
      : "O arquivo rpg-idle.json não tem um formato de animação válido.",
  )
  const idleAnimation = isCharacterAnimation(idleAnimationSource, "idle")
    ? idleAnimationSource
    : null
  const residentsByLocation = new Map<string, NpcState[]>()

  useEffect(() => {
    let active = true

    async function loadRunAnimation() {
      try {
        const response = await fetch("/rpg-run.json")
        if (!response.ok) {
          throw new Error(`Não foi possível carregar a animação de corrida (${response.status}).`)
        }
        const payload: unknown = await response.json()
        if (!isCharacterAnimation(payload, "run")) {
          throw new Error("O arquivo rpg-run.json não tem um formato de animação válido.")
        }
        if (active) setRunAnimation(payload)
      } catch (error) {
        if (active) {
          setAnimationError(error instanceof Error ? error.message : "Falha ao carregar a animação.")
        }
      }
    }

    void loadRunAnimation()
    return () => {
      active = false
    }
  }, [])

  for (const npc of npcs) {
    const locationId = npc.home_id ?? "farm-1"
    const residents = residentsByLocation.get(locationId) ?? []
    residents.push(npc)
    residentsByLocation.set(locationId, residents)
  }

  const selectedNpc = npcs.find((npc) => npc.id === selectedNpcId)
  const locations = map.locations

  return (
    <div className="village-scene">
      {(runAnimation || idleAnimation) && (
        <style>
          {runAnimation ? getAnimationStyles(runAnimation) : ""}
          {idleAnimation ? getAnimationStyles(idleAnimation) : ""}
        </style>
      )}
      <div className="village-scene__sky" aria-hidden="true">
        <span className="village-cloud village-cloud--one" />
        <span className="village-cloud village-cloud--two" />
        <span className="village-sun" />
      </div>
      <div
        className="village-map"
        style={{
          gridTemplateColumns: `repeat(${map.width}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${map.height}, minmax(136px, auto))`,
        }}
        role="group"
        aria-label={`Mapa da vila às ${time}, criado por ${map.designer}`}
      >
        {locations.map((location) => {
          const residents = residentsByLocation.get(location.id) ?? []
          return (
            <section
              className={`village-place village-place--${location.type}`}
              key={location.id}
              style={{ gridColumn: location.x, gridRow: location.y }}
              aria-label={`${location.name}${residents.length ? `, ${residents.length} moradores` : ""}`}
            >
              <VillageBuilding location={location} />
              <div className="village-place__residents">
                {residents.map((npc) => {
                  const index = npcs.findIndex((resident) => resident.id === npc.id)
                  const selected = npc.id === selectedNpcId
                  return (
                    <button
                      className={`villager-button${selected ? " selected" : ""}`}
                      key={npc.id}
                      type="button"
                      aria-pressed={selected}
                      aria-label={`${npc.name}. ${npc.profession}. ${npc.activity}`}
                      onClick={() => setSelectedNpcId(selected ? null : npc.id)}
                    >
                      <VillagerSprite npc={npc} index={index} />
                    </button>
                  )
                })}
              </div>
              <span className="village-place__name">{location.name}</span>
              {location.type === "hotel" && (
                <span className="village-place__detail">{location.rooms} quartos</span>
              )}
            </section>
          )
        })}
      </div>
      <div className="village-scene__footer">
        <span className="village-resident-count">✦ {npcs.length} moradores pela vila</span>
        <span className="village-clock">{time}</span>
      </div>
      {animationError && <p className="village-animation-error" role="alert">{animationError}</p>}
      {selectedNpc && (
        <p className="village-selected" role="status">
          <strong>{selectedNpc.name}</strong> · {selectedNpc.profession} · {selectedNpc.activity}
        </p>
      )}
    </div>
  )
}
