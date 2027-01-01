import type { ClassId } from "../lib/rules";

export type MapCar = { id: string; cls: ClassId; paint: string; ring: string; label?: string; moving: boolean; at: () => { x: number; z: number; angle: number } };
export type MapProps = {
  cars?: MapCar[]; path?: number[]; pickup?: string; dropoff?: string; selected?: string | null; follow?: string | null;
  onCar?: (id: string) => void; onPlace?: (id: string) => void;
};
