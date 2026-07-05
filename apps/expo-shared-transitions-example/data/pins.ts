export interface Pin {
  id: string
  seed: string
  title: string
  author: string
  avatar: string
  description: string
  /** height / width — drives the staggered card height */
  ratio: number
  color: string
  saves: number
}

export const PINS: Pin[] = [
  { id: '1', seed: 'meadow', title: 'Morning meadow', author: 'Elsa Nyström', avatar: 'elsa', description: 'Soft light over wildflowers — the perfect calm-morning mood board.', ratio: 1.5, color: '#cfe8d5', saves: 1240 },
  { id: '2', seed: 'ceramic', title: 'Hand-thrown mug', author: 'Studio Lera', avatar: 'lera', description: 'Matte stoneware in warm clay tones. Slow living, one cup at a time.', ratio: 1.0, color: '#e8dccf', saves: 842 },
  { id: '3', seed: 'coastline', title: 'North coastline', author: 'Ivar Berg', avatar: 'ivar', description: 'Cold water, big skies. Saved for the next road trip north.', ratio: 1.65, color: '#cdd9e8', saves: 2103 },
  { id: '4', seed: 'pasta', title: 'Fresh tagliatelle', author: 'Cucina', avatar: 'cucina', description: 'Egg pasta rolled thin, tossed in brown butter and sage.', ratio: 1.2, color: '#e8d6cf', saves: 3390 },
  { id: '5', seed: 'archway', title: 'Old town archway', author: 'Nora Krool', avatar: 'nora', description: 'Weathered stone and a slice of afternoon sun. Travel inspo.', ratio: 1.45, color: '#e3cfe8', saves: 655 },
  { id: '6', seed: 'linen', title: 'Sunlit linen', author: 'Hemma', avatar: 'hemma', description: 'Rumpled, natural, unfussy. Bedroom refresh ideas.', ratio: 0.85, color: '#e8e3cf', saves: 980 },
  { id: '7', seed: 'forest', title: 'Pine forest path', author: 'Ola Sund', avatar: 'ola', description: 'Quiet trail through the pines — grounding and green.', ratio: 1.55, color: '#cfe8e6', saves: 1770 },
  { id: '8', seed: 'bloom', title: 'First bloom', author: 'Trädgård', avatar: 'tradgard', description: 'The first blossom of the season. Garden planning starts here.', ratio: 1.1, color: '#e8cfd9', saves: 1450 },
  { id: '9', seed: 'harbor', title: 'Quiet harbor', author: 'Sund', avatar: 'sund', description: 'Wooden boats and still water at golden hour.', ratio: 1.4, color: '#cfd6e8', saves: 720 },
  { id: '10', seed: 'loaf', title: 'Sourdough loaf', author: 'Bageri', avatar: 'bageri', description: 'Blistered crust, open crumb. Weekend bake goals.', ratio: 1.0, color: '#e8ddcf', saves: 2890 },
  { id: '11', seed: 'atelier', title: 'Painter’s atelier', author: 'Konst', avatar: 'konst', description: 'Brushes, jars, and northern light. Studio envy.', ratio: 1.3, color: '#e8e0cf', saves: 512 },
  { id: '12', seed: 'terrazzo', title: 'Terrazzo detail', author: 'Ytan', avatar: 'ytan', description: 'Speckled surfaces and soft edges. Material moodboard.', ratio: 0.95, color: '#e6e8cf', saves: 634 },
]

const byId = new Map(PINS.map((p) => [p.id, p]))

export function getPin(id: string | undefined): Pin | undefined {
  return id ? byId.get(id) : undefined
}

/** "More like this" — everything except the current pin. */
export function relatedTo(id: string | undefined, count = 6): Pin[] {
  return PINS.filter((p) => p.id !== id).slice(0, count)
}

export function imageUri(seed: string, width: number, height: number): string {
  return `https://picsum.photos/seed/${seed}/${Math.round(width)}/${Math.round(height)}`
}

export function avatarUri(seed: string, size = 64): string {
  return `https://picsum.photos/seed/${seed}-avatar/${size}/${size}`
}

export function formatSaves(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`
}
