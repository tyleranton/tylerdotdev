import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

const sizes = [16, 32, 48, 64]

export async function writeFavicon(output, svg) {
  // ICO stores a 6-byte header, one 16-byte directory entry per image, then the PNGs.
  const directory = Buffer.alloc(6 + 16 * sizes.length)
  directory.writeUInt16LE(1, 2) // Icon
  directory.writeUInt16LE(sizes.length, 4)
  let offset = directory.length
  const images = sizes.map((size, index) => {
    const image = new Resvg(svg, {
      fitTo: { mode: 'width', value: size },
      font: { loadSystemFonts: false }
    }).render()
    if (image.width !== size || image.height !== size) throw new Error('Favicon SVG must be square')
    const png = image.asPng()
    const entry = 6 + 16 * index
    directory[entry] = size
    directory[entry + 1] = size
    directory.writeUInt16LE(1, entry + 4) // Color planes
    directory.writeUInt16LE(32, entry + 6) // Bits per pixel, including alpha
    directory.writeUInt32LE(png.length, entry + 8)
    directory.writeUInt32LE(offset, entry + 12)
    offset += png.length
    return png
  })
  await writeFile(join(output, 'favicon.ico'), Buffer.concat([directory, ...images]))
}
