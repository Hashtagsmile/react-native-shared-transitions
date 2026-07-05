export interface Pin {
  id: string
  seed: string
  title: string
  author: string
  /** height / width — drives the staggered card height */
  ratio: number
  color: string
}

export const PINS: Pin[] = [
  { id: '1', seed: 'meadow', title: 'Morning meadow', author: 'Elsa N.', ratio: 1.35, color: '#cfe8d5' },
  { id: '2', seed: 'ceramic', title: 'Hand-thrown mug', author: 'Studio Lera', ratio: 1.0, color: '#e8dccf' },
  { id: '3', seed: 'coastline', title: 'North coastline', author: 'Ivar B.', ratio: 1.55, color: '#cdd9e8' },
  { id: '4', seed: 'pasta', title: 'Fresh tagliatelle', author: 'Cucina', ratio: 1.15, color: '#e8d6cf' },
  { id: '5', seed: 'archway', title: 'Old town archway', author: 'Nora K.', ratio: 1.45, color: '#e3cfe8' },
  { id: '6', seed: 'linen', title: 'Sunlit linen', author: 'Hemma', ratio: 0.9, color: '#e8e3cf' },
  { id: '7', seed: 'forest', title: 'Pine forest path', author: 'Ola S.', ratio: 1.5, color: '#cfe8e6' },
  { id: '8', seed: 'bloom', title: 'First bloom', author: 'Trädgård', ratio: 1.1, color: '#e8cfd9' },
  { id: '9', seed: 'harbor', title: 'Quiet harbor', author: 'Sund', ratio: 1.4, color: '#cfd6e8' },
  { id: '10', seed: 'loaf', title: 'Sourdough loaf', author: 'Bageri', ratio: 1.0, color: '#e8ddcf' },
]

const byId = new Map(PINS.map((p) => [p.id, p]))

export function getPin(id: string | undefined): Pin | undefined {
  return id ? byId.get(id) : undefined
}

/** A few "more like this" pins — everything except the current one. */
export function relatedTo(id: string | undefined, count = 4): Pin[] {
  return PINS.filter((p) => p.id !== id).slice(0, count)
}

export function imageUri(seed: string, width: number, height: number): string {
  return `https://picsum.photos/seed/${seed}/${Math.round(width)}/${Math.round(height)}`
}
