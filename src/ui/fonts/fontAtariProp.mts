import { FONT_DATA, FONT_H } from './fontAtari8x8.mjs'
import type { BitmapFont } from '../types.mjs'

/** Per-character left bit offset (0–7): how many MSB columns to skip before the first set pixel.
 *  Computed by finding the leftmost set bit column across all rows of each glyph. */
export const FONT_OFFSETS: Uint8Array = new Uint8Array([
	//  32   33   34   35   36   37   38   39   40   41   42   43   44   45   46   47
	     0,   3,   1,   0,   1,   0,   0,   3,   3,   1,   0,   1,   2,   1,   3,   0,
	//  48   49   50   51   52   53   54   55   56   57   58   59   60   61   62   63
	     1,   1,   1,   1,   1,   1,   1,   1,   1,   1,   3,   2,   2,   1,   1,   1,
	//  64   65   66   67   68   69   70   71   72   73   74   75   76   77   78   79
	     1,   1,   1,   1,   1,   1,   1,   1,   1,   2,   1,   1,   1,   0,   1,   1,
	//  80   81   82   83   84   85   86   87   88   89   90   91   92   93   94   95
	     1,   1,   1,   1,   1,   1,   1,   0,   1,   1,   1,   2,   0,   2,   1,   0,
	//  96   97   98   99  100  101  102  103  104  105  106  107  108  109  110  111
	     0,   1,   1,   1,   1,   1,   2,   1,   1,   2,   1,   1,   2,   0,   1,   1,
	// 112  113  114  115  116  117  118  119  120  121  122  123  124  125  126
	     1,   1,   1,   1,   1,   1,   1,   0,   1,   1,   1,   1,   3,   1,   0,
])

/** Per-character render width in pixels, derived by trimming leading and trailing
 *  empty columns from each glyph in the Atari 8-bit ROM character set. */
export const FONT_WIDTHS: Uint8Array = new Uint8Array([
	//  32   33   34   35   36   37   38   39   40   41   42   43   44   45   46   47
	     4,   2,   6,   8,   6,   7,   7,   2,   4,   4,   8,   6,   3,   6,   2,   7,
	//  48   49   50   51   52   53   54   55   56   57   58   59   60   61   62   63
	     6,   6,   6,   6,   7,   6,   6,   6,   6,   6,   2,   3,   5,   6,   5,   6,
	//  64   65   66   67   68   69   70   71   72   73   74   75   76   77   78   79
	     6,   6,   6,   6,   6,   6,   6,   6,   6,   4,   6,   6,   6,   7,   6,   6,
	//  80   81   82   83   84   85   86   87   88   89   90   91   92   93   94   95
	     6,   6,   6,   6,   6,   6,   6,   7,   6,   6,   6,   4,   7,   4,   6,   8,
	//  96   97   98   99  100  101  102  103  104  105  106  107  108  109  110  111
	     7,   6,   6,   6,   6,   6,   5,   6,   6,   4,   6,   6,   4,   7,   6,   6,
	// 112  113  114  115  116  117  118  119  120  121  122  123  124  125  126
	     6,   6,   6,   6,   6,   6,   6,   7,   6,   6,   6,   6,   2,   6,   7,
])

/** Proportional variant of the Atari 8-bit ROM font.
 *  Uses the same 8×8 bitmaps as fontAtari8x8 but with per-character widths and
 *  left offsets, giving natural proportional spacing between glyphs. */
export const ATARI_PROP_FONT: BitmapFont = {
	charH: FONT_H,
	charW: 8,
	data: FONT_DATA,
	charWidths: FONT_WIDTHS,
	charOffsets: FONT_OFFSETS,
}
