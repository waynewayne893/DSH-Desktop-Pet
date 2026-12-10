/**
 * Atlas layout — dsh-desktop-pet character pack protocol.
 *
 * Asuka/Codex v2 extended atlas: 1536×2288, 8 cols × 11 rows, cell 192×208,
 * 73 valid frames + 15 transparent padding cells (never rendered as frames).
 * framesPerRow (row-major): [6,8,8,4,5,8,6,6,6,8,8].
 *
 * Pure module — no Electron/window dependencies; unit-tested with node --test.
 */

export const ASUKA_V2_LAYOUT = Object.freeze({
  cols: 8,
  rows: 11,
  cellWidth: 192,
  cellHeight: 208,
  framesPerRow: Object.freeze([6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8]),
});

export function validateFramesPerRow(framesPerRow, cols, rows) {
  const errors = [];
  if (!Array.isArray(framesPerRow)) errors.push('framesPerRow must be an array');
  if (Array.isArray(framesPerRow)) {
    if (framesPerRow.length !== rows) errors.push(`framesPerRow length ${framesPerRow.length} != rows ${rows}`);
    framesPerRow.forEach((n, i) => {
      if (!Number.isInteger(n) || n < 1 || n > cols) errors.push(`framesPerRow[${i}]=${n} out of 1..${cols}`);
    });
  }
  return errors;
}

/**
 * @param {{cols?:number, rows?:number, cellWidth?:number, cellHeight?:number, framesPerRow?:number[]}} spec
 */
export function createAtlasLayout(spec = {}) {
  const cols = spec.cols ?? ASUKA_V2_LAYOUT.cols;
  const rows = spec.rows ?? ASUKA_V2_LAYOUT.rows;
  const cellWidth = spec.cellWidth ?? ASUKA_V2_LAYOUT.cellWidth;
  const cellHeight = spec.cellHeight ?? ASUKA_V2_LAYOUT.cellHeight;
  const framesPerRow = spec.framesPerRow ?? ASUKA_V2_LAYOUT.framesPerRow;

  const errors = validateFramesPerRow(framesPerRow, cols, rows);
  if (errors.length > 0) throw new Error(`invalid atlas spec: ${errors.join('; ')}`);
  if (!Number.isInteger(cols) || cols < 1 || !Number.isInteger(rows) || rows < 1) {
    throw new Error('cols/rows must be positive integers');
  }
  if (!Number.isInteger(cellWidth) || cellWidth < 1 || !Number.isInteger(cellHeight) || cellHeight < 1) {
    throw new Error('cell size must be positive integers');
  }

  const validFrameCount = framesPerRow.reduce((a, b) => a + b, 0);

  return {
    cols, rows, cellWidth, cellHeight, framesPerRow, validFrameCount,
    /** Pixel rect of a cell (valid or not — caller must check isValidFrame first). */
    frameRect(row, col) {
      return { x: col * cellWidth, y: row * cellHeight, width: cellWidth, height: cellHeight };
    },
    /** Transparent padding cells must never be treated as animation frames. */
    isValidFrame(row, col) {
      return row >= 0 && row < rows && col >= 0 && Number.isInteger(col) && col < framesPerRow[row];
    },
    rowFrameCount(row) {
      if (!Number.isInteger(row) || row < 0 || row >= rows) return 0;
      return framesPerRow[row];
    },
  };
}
