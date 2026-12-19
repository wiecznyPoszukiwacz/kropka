/* tslint:disable */
/* eslint-disable */

/**
 * Flood-fill state: the grid, the queue of cells to visit and progress counters.
 */
export class BfsEngine {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Returns a pointer to the cell buffer inside the module's linear memory.
     * The buffer is `width * height` bytes long and never moves after construction.
     */
    data_ptr(): number;
    /**
     * Number of cells flooded since the last `start`.
     */
    flooded(): number;
    /**
     * Number of cells that are not walls.
     */
    free_cells(): number;
    /**
     * Creates a grid of the given size with the walls already drawn and no flood running.
     */
    constructor(width: number, height: number);
    /**
     * Number of distance rings flooded since the last `start`.
     */
    rings(): number;
    /**
     * Clears any previous flood and starts a new one at `(x, y)`.
     * Returns `false`, leaving the grid cleared, when the point is outside the grid or on a wall.
     */
    start(x: number, y: number): boolean;
    /**
     * Floods the next `rings` distance rings: all cells one step further from the start, then the
     * next step, and so on. Working in whole rings keeps the wave front moving at a constant speed
     * however long the front has grown. Returns `true` while cells are still waiting in the queue.
     */
    step(rings: number): boolean;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_bfsengine_free: (a: number, b: number) => void;
    readonly bfsengine_data_ptr: (a: number) => number;
    readonly bfsengine_flooded: (a: number) => number;
    readonly bfsengine_free_cells: (a: number) => number;
    readonly bfsengine_new: (a: number, b: number) => number;
    readonly bfsengine_rings: (a: number) => number;
    readonly bfsengine_start: (a: number, b: number, c: number) => number;
    readonly bfsengine_step: (a: number, b: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
