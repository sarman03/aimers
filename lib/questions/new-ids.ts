import { newOptionId } from "./schema";

/** Ids for a new question's four blank options (made on the server so rendering stays pure). */
export const seedOptionIds = (): string[] => Array.from({ length: 4 }, newOptionId);
