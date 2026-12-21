export interface Frame {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}
export function jpeg(bytes: Uint8Array, orient: boolean): Promise<Frame>;
export function webp(bytes: Uint8Array, orient: null): Promise<Frame>;
