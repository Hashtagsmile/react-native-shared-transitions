import React from 'react'
import { View, StyleSheet } from 'react-native'

/**
 * Minimal 2-column masonry: split items across two columns and let each item
 * define its own height. No layout library needed for the demo.
 */
export function StaggeredGrid<T>({
  items,
  renderItem,
  gap = 12,
}: {
  items: T[]
  renderItem: (item: T, index: number) => React.ReactNode
  gap?: number
}) {
  const columns: T[][] = [[], []]
  items.forEach((item, i) => columns[i % 2].push(item))

  return (
    <View style={[styles.row, { gap }]}>
      {columns.map((col, ci) => (
        <View key={ci} style={[styles.col, { gap }]}>
          {col.map((item, i) => (
            <React.Fragment key={ci * 1000 + i}>
              {renderItem(item, ci * 1000 + i)}
            </React.Fragment>
          ))}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  col: {
    flex: 1,
  },
})
