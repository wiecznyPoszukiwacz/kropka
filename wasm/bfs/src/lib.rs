//! Breadth-first flood fill over a grid with walls.
//!
//! The engine owns one byte per cell and exposes a pointer to that buffer, so a
//! Kropka display can render it straight from the module's linear memory without
//! copying. Cell values are palette indices; the page supplies matching colors.

use std::collections::VecDeque;
use wasm_bindgen::prelude::*;

/// A cell the flood has not reached yet.
const EMPTY: u8 = 0;
/// An obstacle; the flood never enters it.
const WALL: u8 = 1;
/// A flooded cell in an even distance band.
const FLOODED_A: u8 = 2;
/// A flooded cell in an odd distance band.
const FLOODED_B: u8 = 3;
/// A cell waiting in the queue: the front of the wave.
const FRONTIER: u8 = 4;

/// Width, in steps from the start, of one distance band.
/// Alternating bands make the shape of the wave visible after it has passed.
const BAND: u32 = 6;

/// Flood-fill state: the grid, the queue of cells to visit and progress counters.
#[wasm_bindgen]
pub struct BfsEngine {
    width: u32,
    height: u32,
    /// One byte per cell, row by row. This is the buffer the display reads.
    cells: Vec<u8>,
    /// Cells waiting to be flooded: `(x, y, distance from the start)`.
    queue: VecDeque<(u32, u32, u32)>,
    /// Number of cells flooded since the last `start`.
    flooded: u32,
    /// Number of cells that are not walls.
    free: u32,
    /// Number of distance rings flooded so far: every cell closer to the start than this is flooded.
    rings: u32,
}

#[wasm_bindgen]
impl BfsEngine {
    /// Creates a grid of the given size with the walls already drawn and no flood running.
    #[wasm_bindgen(constructor)]
    pub fn new(width: u32, height: u32) -> Self {
        let mut cells = vec![EMPTY; (width * height) as usize];
        build_walls(&mut cells, width as i32, height as i32);
        let free = cells.iter().filter(|&&cell| cell != WALL).count() as u32;

        BfsEngine {
            width,
            height,
            cells,
            queue: VecDeque::new(),
            flooded: 0,
            free,
            rings: 0,
        }
    }

    /// Returns a pointer to the cell buffer inside the module's linear memory.
    /// The buffer is `width * height` bytes long and never moves after construction.
    pub fn data_ptr(&self) -> *const u8 {
        self.cells.as_ptr()
    }

    /// Clears any previous flood and starts a new one at `(x, y)`.
    /// Returns `false`, leaving the grid cleared, when the point is outside the grid or on a wall.
    pub fn start(&mut self, x: u32, y: u32) -> bool {
        for cell in self.cells.iter_mut() {
            if *cell != WALL {
                *cell = EMPTY;
            }
        }
        self.queue.clear();
        self.flooded = 0;
        self.rings = 0;

        if x >= self.width || y >= self.height {
            return false;
        }
        let index = (y * self.width + x) as usize;
        if self.cells[index] == WALL {
            return false;
        }

        self.cells[index] = FRONTIER;
        self.queue.push_back((x, y, 0));
        true
    }

    /// Floods the next `rings` distance rings: all cells one step further from the start, then the
    /// next step, and so on. Working in whole rings keeps the wave front moving at a constant speed
    /// however long the front has grown. Returns `true` while cells are still waiting in the queue.
    pub fn step(&mut self, rings: u32) -> bool {
        self.rings += rings;
        while let Some(&(x, y, distance)) = self.queue.front() {
            if distance >= self.rings {
                break;
            }
            self.queue.pop_front();

            let index = (y * self.width + x) as usize;
            self.cells[index] = if (distance / BAND) % 2 == 0 { FLOODED_A } else { FLOODED_B };
            self.flooded += 1;

            let neighbours = [
                (x as i32 - 1, y as i32),
                (x as i32 + 1, y as i32),
                (x as i32, y as i32 - 1),
                (x as i32, y as i32 + 1),
            ];
            for (nx, ny) in neighbours {
                if nx < 0 || ny < 0 || nx >= self.width as i32 || ny >= self.height as i32 {
                    continue;
                }
                let neighbour = (ny as u32 * self.width + nx as u32) as usize;
                if self.cells[neighbour] == EMPTY {
                    self.cells[neighbour] = FRONTIER;
                    self.queue.push_back((nx as u32, ny as u32, distance + 1));
                }
            }
        }
        !self.queue.is_empty()
    }

    /// Number of distance rings flooded since the last `start`.
    pub fn rings(&self) -> u32 {
        self.rings
    }

    /// Number of cells flooded since the last `start`.
    pub fn flooded(&self) -> u32 {
        self.flooded
    }

    /// Number of cells that are not walls.
    pub fn free_cells(&self) -> u32 {
        self.free
    }
}

/// Marks one cell as a wall; coordinates outside the grid are ignored.
fn wall(cells: &mut [u8], width: i32, height: i32, x: i32, y: i32) {
    if x >= 0 && y >= 0 && x < width && y < height {
        cells[(y * width + x) as usize] = WALL;
    }
}

/// Opens one cell of a wall; coordinates outside the grid are ignored.
fn door(cells: &mut [u8], width: i32, height: i32, x: i32, y: i32) {
    if x >= 0 && y >= 0 && x < width && y < height {
        cells[(y * width + x) as usize] = EMPTY;
    }
}

/// Draws a ring of walls around `(cx, cy)` with an opening at the bottom or at the top.
fn ring(cells: &mut [u8], width: i32, height: i32, cx: i32, cy: i32, radius: i32, opening_at_bottom: bool) {
    let r = radius as f32;
    for dy in -radius - 1..=radius + 1 {
        for dx in -radius - 1..=radius + 1 {
            let distance = ((dx * dx + dy * dy) as f32).sqrt();
            if (distance - r).abs() > 0.75 {
                continue;
            }
            let in_opening = dx.abs() <= 2 && if opening_at_bottom { dy > 0 } else { dy < 0 };
            if !in_opening {
                wall(cells, width, height, cx + dx, cy + dy);
            }
        }
    }
}

/// Draws the obstacle course. Everything is placed relative to the grid size:
/// a room with two doors, two nested rings, a diagonal, a serpentine corridor and a field of pillars.
fn build_walls(cells: &mut [u8], width: i32, height: i32) {
    /// Scales a fraction of the grid width or height to a cell coordinate.
    fn at(size: i32, fraction: f32) -> i32 {
        (size as f32 * fraction) as i32
    }

    // Room in the top-left corner, closed by the grid edges: a right wall and a bottom wall, each with a door.
    let room_right = at(width, 0.28);
    let room_bottom = at(height, 0.58);
    for y in 0..=room_bottom {
        wall(cells, width, height, room_right, y);
    }
    for x in 0..=room_right {
        wall(cells, width, height, x, room_bottom);
    }
    for offset in 0..5 {
        door(cells, width, height, room_right, at(height, 0.24) + offset);
        door(cells, width, height, at(width, 0.12) + offset, room_bottom);
    }

    // Partition inside the room, reaching down from the top.
    for y in 0..at(height, 0.40) {
        wall(cells, width, height, at(width, 0.16), y);
    }

    // Two nested rings with openings on opposite sides.
    let ring_x = at(width, 0.66);
    let ring_y = at(height, 0.30);
    ring(cells, width, height, ring_x, ring_y, at(height, 0.22), true);
    ring(cells, width, height, ring_x, ring_y, at(height, 0.11), false);

    // Diagonal wall climbing from the bottom edge towards the middle.
    let diagonal_x = at(width, 0.40);
    let diagonal_y = at(height, 0.97);
    for step in 0..at(height, 0.34) {
        wall(cells, width, height, diagonal_x + step, diagonal_y - step);
        wall(cells, width, height, diagonal_x + step + 1, diagonal_y - step);
    }

    // Serpentine corridor in the bottom-right corner: two rails with alternating teeth.
    let rail_left = at(width, 0.66);
    let rail_right = at(width, 0.96);
    let rail_top = at(height, 0.68);
    let rail_bottom = at(height, 0.93);
    for x in rail_left..=rail_right {
        wall(cells, width, height, x, rail_top);
        wall(cells, width, height, x, rail_bottom);
    }
    for y in rail_top..=rail_bottom {
        wall(cells, width, height, rail_right, y);
    }
    let tooth_gap = 5;
    let mut tooth = 0;
    let mut x = rail_left + 7;
    while x < rail_right - 3 {
        if tooth % 2 == 0 {
            for y in rail_top..rail_bottom - tooth_gap {
                wall(cells, width, height, x, y);
            }
        } else {
            for y in rail_top + tooth_gap + 1..=rail_bottom {
                wall(cells, width, height, x, y);
            }
        }
        tooth += 1;
        x += 7;
    }

    // Field of staggered pillars in the bottom-left corner.
    let mut row = 0;
    let mut y = at(height, 0.68);
    while y < at(height, 0.95) {
        let mut x = at(width, 0.05) + if row % 2 == 0 { 0 } else { 4 };
        while x < at(width, 0.34) {
            for dy in 0..2 {
                for dx in 0..2 {
                    wall(cells, width, height, x + dx, y + dy);
                }
            }
            x += 8;
        }
        row += 1;
        y += 6;
    }
}
