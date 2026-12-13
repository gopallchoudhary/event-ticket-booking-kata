import bcrypt from "bcrypt";
export const passwords = { hash: (value: string) => bcrypt.hash(value, 12) };
