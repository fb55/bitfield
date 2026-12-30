import { describe, expect, it } from "vitest";

import BitField from "./index.js";

const data = Array.from("011011100110111", Number).map(Boolean);

describe("bitfield", () => {
    describe("constructor", () => {
        it("should be empty when initialized", () => {
            const field = new BitField(data.length);

            for (let index = 0; index < data.length; index++) {
                expect(field.get(index)).toBe(false);
            }
        });

        it("should assume size 0 if no data or size passed in", () => {
            const field = new BitField();

            expect(field.buffer).not.toBeNull();
            expect(field).toHaveLength(0);
        });

        it("should accept a typed array as input", () => {
            const original = new BitField(0, { grow: 100 });
            original.set(15);
            const copy = new BitField(original.buffer);

            expect(copy.get(15)).toBe(true);
        });

        // oxlint-disable-next-line max-statements -- One check per size.
        it("correct size bitfield", () => {
            expect(new BitField(1).buffer).toHaveLength(1);
            expect(new BitField(1)).toHaveLength(8);
            expect(new BitField(2).buffer).toHaveLength(1);
            expect(new BitField(3).buffer).toHaveLength(1);
            expect(new BitField(4).buffer).toHaveLength(1);
            expect(new BitField(5).buffer).toHaveLength(1);
            expect(new BitField(6).buffer).toHaveLength(1);
            expect(new BitField(7).buffer).toHaveLength(1);
            expect(new BitField(8).buffer).toHaveLength(1);
            expect(new BitField(9).buffer).toHaveLength(2);
            expect(new BitField(10).buffer).toHaveLength(2);
            expect(new BitField(11).buffer).toHaveLength(2);
            expect(new BitField(12).buffer).toHaveLength(2);
            expect(new BitField(13).buffer).toHaveLength(2);
            expect(new BitField(14).buffer).toHaveLength(2);
            expect(new BitField(15).buffer).toHaveLength(2);
            expect(new BitField(16).buffer).toHaveLength(2);
            expect(new BitField(17).buffer).toHaveLength(3);
            expect(new BitField(17)).toHaveLength(24);
        });
    });

    describe("`set`", () => {
        it("should reach bits past 2 ** 31", () => {
            // 256 MiB, mapped lazily: the test touches only the last page.
            const field = new BitField(2 ** 31 + 16);
            field.set(2 ** 31 + 1);
            field.setAll([true], 2 ** 31 + 9);
            const bits: [index: number, isSet: boolean][] = [];
            field.forEach(
                (isSet, index) => {
                    bits.push([index, isSet]);
                },
                2 ** 31,
                field.length,
            );

            expect(bits.filter(([, isSet]) => isSet)).toStrictEqual([
                [2 ** 31 + 1, true],
                [2 ** 31 + 9, true],
            ]);
            expect(field.get(2 ** 31 + 1)).toBe(true);
            expect(field).toHaveLength(2 ** 31 + 16);
        });

        it("should reproduce written data", () => {
            const field = new BitField(data.length);

            for (const [index, datum] of data.entries()) {
                field.set(index, datum);
            }

            for (const [index, datum] of data.entries()) {
                expect(field.get(index)).toBe(datum);
            }
        });

        it("out-of-bounds reads should be `false`", () => {
            const field = new BitField(data.length);

            for (let index = data.length; index < 1e3; index++) {
                expect(field.get(index)).toBe(false);
            }
        });

        // oxlint-disable-next-line max-statements -- The checks build on one field.
        it("should support disabling a field", () => {
            const field = new BitField(0, { grow: 100 });
            field.set(3, true);

            expect(field.get(3)).toBe(true);

            field.set(3, false);

            // Check the first 10 indices, to ensure we only mutated a single field
            for (let index = 0; index < 10; index++) {
                expect(field.get(index)).toBe(false);
            }

            // Set the first 10 fields, then disable one
            for (let index = 0; index < 10; index++) {
                field.set(index);
            }

            field.set(5, false);
            for (let index = 0; index < 10; index++) {
                expect(field.get(index)).toBe(index !== 5);
            }
        });

        it("should ignore disables out of bounds", () => {
            const field = new BitField(0, { grow: 100 });
            field.set(3, false);

            expect(field.buffer).toHaveLength(0);
        });

        describe("`grow` option", () => {
            it("should not grow by default", () => {
                const field = new BitField(data.length);

                for (let index = 25; index < 125; index++) {
                    index += 8 + Math.floor(32 * Math.random());

                    const oldLength = field.buffer.length;

                    expect(field.get(index)).toBe(false);

                    // Should not have grown for get()
                    expect(field.buffer).toHaveLength(oldLength);

                    field.set(index, true);

                    // Should not have grown for set()
                    expect(field.buffer).toHaveLength(oldLength);
                    expect(field.get(index)).toBe(false);
                }
            });

            it("should be able to grow to infinity", () => {
                const growField = new BitField(data.length, {
                    grow: Number.POSITIVE_INFINITY,
                });

                for (let index = 25; index < 125; index++) {
                    index += 8 + Math.floor(32 * Math.random());

                    const oldLength = growField.buffer.length;

                    expect(growField.get(index)).toBe(false);
                    // Should not have grown for get()
                    expect(growField.buffer).toHaveLength(oldLength);

                    growField.set(index, true);

                    // Should have grown for set()
                    expect(growField.buffer.length).toBeGreaterThanOrEqual(
                        Math.ceil((index + 1) / 8),
                    );
                    expect(growField.get(index)).toBe(true);
                }
            });

            it("should grow up to sizes of 2 ** 32 bits", () => {
                const field = new BitField(0, { grow: 2 ** 32 });
                field.set(100);

                expect(field.get(100)).toBe(true);
            });

            it("should restrict growth to growth option", () => {
                const smallGrowField = new BitField(0, { grow: 50 });

                for (let index = 0; index <= 55; index++) {
                    smallGrowField.set(index, true);

                    // Should have grown for set()
                    expect(smallGrowField.buffer.length).toBeGreaterThanOrEqual(
                        (index >> 3) + 1,
                    );
                    expect(smallGrowField.get(index)).toBe(true);
                }

                for (let index = 56; index < 100; index++) {
                    const oldLength = smallGrowField.buffer.length;
                    smallGrowField.set(index, true);

                    // Should not have grown for set()
                    expect(smallGrowField.buffer).toHaveLength(oldLength);
                    expect(smallGrowField.get(index)).toBe(false);
                }
            });
        });
    });

    describe("`setAll`", () => {
        it("should skip growth when the first bit is beyond the growth limit", () => {
            const field = new BitField(8, { grow: 16 });
            field.setAll([true], 16);

            expect(field).toHaveLength(8);
        });

        it("should still grow up to the offset of an empty write", () => {
            const field = new BitField(8, { grow: 32 });
            field.setAll([], 16);

            expect(field).toHaveLength(16);
        });

        it("should reproduce written data", () => {
            const field = new BitField(data.length);

            field.setAll(data);

            for (const [index, datum] of data.entries()) {
                expect(field.get(index)).toBe(datum);
            }
        });

        it("should support offset", () => {
            const field = new BitField(data.length);

            field.setAll(data, 3);

            for (let index = 0; index < 3; index++) {
                expect(field.get(index)).toBe(false);
            }

            for (let index = 3; index < data.length; index++) {
                expect(field.get(index)).toBe(data[index - 3]);
            }

            for (let index = data.length + 3; index < 1e3; index++) {
                expect(field.get(index)).toBe(false);
            }
        });

        it("should grow if needed", () => {
            const field = new BitField(data.length, { grow: 100 });

            field.setAll(data, 3);

            for (let index = 0; index < 3; index++) {
                expect(field.get(index)).toBe(false);
            }

            for (let index = 3; index < data.length + 3; index++) {
                expect(field.get(index)).toBe(data[index - 3]);
            }

            for (let index = data.length + 3; index < 1e3; index++) {
                expect(field.get(index)).toBe(false);
            }
        });
    });

    describe("`forEach`", () => {
        it("should loop through all values", () => {
            const field = new BitField(data.length);
            field.setAll(data);

            const values: boolean[] = [];

            field.forEach((bit, index) => {
                expect(index).toBe(values.length);
                expect(field.get(index)).toBe(bit);

                values.push(bit);
            });

            expect(values).toStrictEqual(
                // Data has 15 entries, append a `false` to make it match.
                [...data, false],
            );
        });

        it("should loop through some of the values", () => {
            const field = new BitField(data.length);
            field.setAll(data);

            const values: boolean[] = [];

            field.forEach(
                (bit, index) => {
                    expect(field.get(index)).toBe(bit);

                    values.push(bit);
                },
                3,
                11,
            );

            expect(values).toStrictEqual(data.slice(3, 11));
        });
    });

    describe("`isEmpty`", () => {
        it("should return true for an empty BitField", () => {
            // A BitField with 10 bits, all unset
            const field = new BitField(10);

            expect(field.isEmpty()).toBe(true);
        });

        it("should return false for a BitField with at least one bit set", () => {
            const field = new BitField(10);
            // Set the 6th bit
            field.set(5);

            expect(field.isEmpty()).toBe(false);
        });

        it("should return true for a BitField with all bits unset after some were set", () => {
            const field = new BitField(10);
            field.set(3);
            // Unset the 4th bit
            field.set(3, false);

            expect(field.isEmpty()).toBe(true);
        });
    });
});
