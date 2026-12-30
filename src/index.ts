/**
 * Converts a number of bits to a number of bytes.
 * @param numberOfBits - The number of bits to convert.
 * @returns The number of bytes that are needed to store the given number of bits.
 */
function bitsToBytes(numberOfBits: number): number {
    return Math.ceil(numberOfBits / 8);
}

interface BitFieldOptions {
    /**
     * If you `set` an index that is out-of-bounds, the bitfield
     * will automatically grow so that the bitfield is big enough
     * to contain the given index, up to the given size (in bit).
     *
     * If you want the Bitfield to grow indefinitely, pass `Infinity`.
     * @default 0.
     */
    grow?: number;
}

/** Bit-level set/get utility backed by a growable `Uint8Array`. */
export default class BitField {
    /**
     * Grow the bitfield up to this number of entries.
     * @default 0.
     */
    private readonly grow: number;

    /** The internal storage of the bitfield. */
    buffer: Uint8Array;

    /**
     * Constructs a BitField.
     * @param data - Either a number representing the maximum number of supported bits, or a Uint8Array.
     * @param options - Configuration for bitfield growth behavior.
     */
    constructor(data: number | Uint8Array = 0, options?: BitFieldOptions) {
        this.grow = bitsToBytes(options?.grow ?? 0);
        this.buffer =
            typeof data === "number" ? new Uint8Array(bitsToBytes(data)) : data;
    }

    /**
     * The number of bits in the bitfield.
     * @returns The number of bits, a multiple of 8.
     */
    get length(): number {
        return this.buffer.length * 8;
    }

    /**
     * Get a particular bit.
     * @param bitIndex - Bit index to retrieve.
     * @returns A boolean indicating whether the `i`th bit is set.
     */
    get(bitIndex: number): boolean {
        const byteIndex = Math.floor(bitIndex / 8);
        return (
            byteIndex < this.buffer.length &&
            // oxlint-disable-next-line no-implicit-coercion -- `!!` is faster than `Boolean()`.
            !!(this.buffer[byteIndex] & (0b1000_0000 >> (bitIndex % 8)))
        );
    }

    /**
     * Set a particular bit.
     *
     * Will grow the underlying array if the bit is out of bounds and the `grow` option is set.
     * @param bitIndex - Bit index to set.
     * @param value - Value to set the bit to. Defaults to `true`.
     */
    set(bitIndex: number, value = true): void {
        const byteIndex = Math.floor(bitIndex / 8);

        if (value) {
            if (byteIndex >= this.buffer.length) {
                const newLength = Math.max(
                    byteIndex + 1,
                    Math.min(2 * this.buffer.length, this.grow),
                );
                if (newLength <= this.grow) {
                    const newBuffer = new Uint8Array(newLength);
                    newBuffer.set(this.buffer);
                    this.buffer = newBuffer;
                }
            }
            this.buffer[byteIndex] |= 0b1000_0000 >> (bitIndex % 8);
        } else if (byteIndex < this.buffer.length) {
            this.buffer[byteIndex] &= ~(0b1000_0000 >> (bitIndex % 8));
        }
    }

    /**
     * Sets a value or an array of values.
     * @param array - An array of booleans to set.
     * @param offset - The bit offset at which the values are to be written.
     */
    // oxlint-disable-next-line max-statements -- The steps share the position in the buffer.
    setAll(array: ArrayLike<boolean>, offset = 0): void {
        const targetLength = Math.min(
            bitsToBytes(offset + array.length),
            this.grow,
        );

        if (this.buffer.length < targetLength && offset < this.grow * 8) {
            const newBuffer = new Uint8Array(targetLength);
            newBuffer.set(this.buffer);
            this.buffer = newBuffer;
        }

        // Exact division keeps `byteIndex` a small integer, so the loop stays fast.
        let byteIndex = (offset - (offset % 8)) / 8;
        let bitMask = 0b1000_0000 >> (offset % 8);
        // oxlint-disable-next-line typescript/prefer-for-of -- `array` is `ArrayLike`, not guaranteed iterable.
        for (let index = 0; index < array.length; index++) {
            const isElement = array[index];
            this.buffer[byteIndex] =
                (this.buffer[byteIndex] & ~bitMask) | (isElement ? bitMask : 0);

            if (bitMask === 1) {
                byteIndex += 1;

                if (byteIndex >= this.buffer.length) {
                    break;
                }

                bitMask = 0b1000_0000;
            } else {
                bitMask >>= 1;
            }
        }
    }

    /**
     * Loop through the bits in the bitfield.
     * @param callbackfn - Function to be called with the bit value and index.
     * @param start - Index of the first bit to look at.
     * @param end - Index of the first bit that should no longer be considered.
     */
    forEach(
        callbackfn: (bit: boolean, index: number) => void,
        start = 0,
        end: number = this.buffer.length * 8,
    ): void {
        // Exact division keeps `byteIndex` a small integer, so the loop stays fast.
        let byteIndex = (start - (start % 8)) / 8;
        let bitMask = 0b1000_0000 >> (start % 8);

        for (let bitIndex = start; bitIndex < end; bitIndex++) {
            // oxlint-disable-next-line no-implicit-coercion -- `!!` is faster than `Boolean()`.
            callbackfn(!!(this.buffer[byteIndex] & bitMask), bitIndex);

            if (bitMask === 1) {
                byteIndex += 1;
                bitMask = 0b1000_0000;
            } else {
                bitMask >>= 1;
            }
        }
    }

    /**
     * Check if all bits in the Bitfield are unset.
     * @returns A boolean indicating whether all bits are unset.
     */
    isEmpty(): boolean {
        // oxlint-disable-next-line typescript/prefer-for-of -- An index loop is faster on typed arrays.
        for (let index = 0; index < this.buffer.length; index++) {
            if (this.buffer[index] !== 0) {
                return false;
            }
        }
        return true;
    }
}
